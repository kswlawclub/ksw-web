import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { join } from "node:path";
import { loadRatingModule as load } from "./lib/football-rating-test-support.mjs";
import * as tree from "../src/lib/competition-tree.ts";
import * as engine from "../src/lib/knockout-round-engine.ts";
import * as standings from "../src/lib/cup-group-standings.ts";

const schedule = load("src/lib/standard-cup-schedule.ts", { "@/lib/competition-tree": tree });
const ops = load("src/lib/standard-cup-operations.ts", {
  "@/lib/standard-cup-schedule": schedule,
  "@/lib/knockout-round-engine": engine,
  "@/lib/cup-qualification": load("src/lib/cup-qualification.ts", { "@/lib/cup-group-standings": standings }),
});
const lines = readFileSync("scripts/fixtures/standard-cup-87.txt", "utf8").trim();
const dir = "supabase/migrations/";
const migration = (prefix) => readFileSync(dir + readdirSync(dir).find((f) => f.startsWith(prefix + "_")), "utf8");

// Always create our own temporary cluster. Never use a connection string, inherited PG*
// settings, network listener, hosted service, or an existing data directory.
test("V2 organizer cup: real transactions, two concurrent operators, title + optional bronze", async (t) => {
  const root = mkdtempSync("/tmp/ksw-cup-");
  const bin = (name) => join(process.env.PGBIN ?? "/usr/bin", name);
  const env = { PATH: process.env.PATH, LC_ALL: "C", HOME: root };
  const pg = (cmd, ...args) => execFileSync(bin(cmd), args, { env, encoding: "utf8", timeout: 20000 });
  const data = join(root, "db");
  let running = false;
  t.after(() => {
    if (running) pg("pg_ctl", "-D", data, "-m", "fast", "-w", "stop");
    rmSync(root, { recursive: true, force: true });
  });
  pg("initdb", "-D", data, "-U", "fixture", "--no-locale", "-E", "UTF8", "-A", "trust");
  pg("pg_ctl", "-D", data, "-l", join(root, "log"), "-o", "-k " + root + " -c listen_addresses=''", "-w", "start");
  running = true;
  const sql = (query, role = "service_role") =>
    new Promise((resolve, reject) => {
      const child = spawn(
        bin("psql"),
        ["-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-U", "fixture", "-h", root, "postgres"],
        { env, timeout: 12000 },
      );
      let out = "",
        err = "";
      child.stdout.on("data", (b) => (out += b));
      child.stderr.on("data", (b) => (err += b));
      child.on("error", reject);
      child.on("close", (code) => (code ? reject(Error(err.slice(-1000))) : resolve(out.trim())));
      child.stdin.end("set role " + role + ";\n" + query);
    });
  await sql(
    `
    create role service_role bypassrls;
    create role anon;
    create role authenticated;
    create table leagues(id uuid primary key,competition_type text,season_status text);
    create table teams(id uuid primary key,name text);
    create table matches(id uuid primary key default gen_random_uuid(),league_id uuid references leagues,
      home_team_id uuid not null references teams,away_team_id uuid not null references teams,
      home_score int,away_score int,venue text,match_date timestamptz,status text,match_type text);
    ${["202607290001", "202607300005", "202607300006", "202607300007", "202607300008", "202607300009", "202607300010", "202607300012", "202608020002", "202608020003"].map(migration).join("\n")}
    grant all on all tables in schema public to service_role;
    ${migration("20261214000100")}`,
    "fixture",
  );
  assert.equal(await sql(readFileSync("scripts/sql/verify_standard_cup.sql", "utf8"), "fixture"), "t|{}");
  for (const role of ["authenticated", "anon"]) {
    await assert.rejects(sql("select * from standard_cup_decisions", role), /permission denied/);
    await assert.rejects(sql("select apply_standard_cup(null,0,'{}')", role), /permission denied/);
  }
  let id = randomUUID();
  const state = async () => JSON.parse(await sql(`select standard_cup_state('${id}')`));
  const write = (s, p) =>
    sql(`select apply_standard_cup('${id}',${s.revision},'${JSON.stringify(p).replaceAll("'", "''")}'::jsonb)`);
  const seed = async (sizes) => {
    let setup = `insert into leagues values('${id}','cup','active');insert into competition_knockout_configs(competition_id) values('${id}');`;
    sizes.forEach((count, i) => {
      const gid = randomUUID(),
        letter = schedule.groupCode(i);
      setup += `insert into competition_groups(id,competition_id,name,sort_order) values('${gid}','${id}','${letter}',${i});`;
      for (let n = 1; n <= count; n++) {
        const tid = randomUUID();
        setup += `insert into teams values('${tid}','Team ${letter + n}');insert into competition_teams(competition_id,team_id,group_id,display_order) values('${id}','${tid}','${gid}',${n});`;
      }
    });
    await sql(setup);
    return state();
  };
  const opening = (s, raw, bronze) =>
    ops.openingPayload(
      s,
      raw,
      bronze,
      schedule.drawMap(s).map((t) => t.team_id),
      randomUUID,
    );
  let s = await seed([5, 5, 5, 5, 4, 4, 4, 4]);
  const run = async (cmd) => {
    await write(s, ops.confirmedChange(s, cmd));
    s = await state();
  };
  const race = async (p) => {
    const outcomes = await Promise.allSettled([write(s, p), write(s, p)]);
    assert.equal(outcomes.filter((o) => o.status === "fulfilled").length, 1, String(outcomes[0].reason));
    assert.match(outcomes.find((o) => o.status === "rejected").reason.message, /stale_schedule/);
    await assert.rejects(write(s, p), /stale_schedule/);
    s = await state();
  };
  const get = (ref) => s.slots.find((f) => f.ref === ref);
  const score = (ref, home = 1, away = 0, extra = {}) => ({ type: "score", score: { ref, home, away, ...extra } });
  const approve = { type: "approve", confirm: true };
  const complete = { type: "complete", confirm: true };
  const reason = "Official synthetic ruling";
  assert.throws(() => opening(s, lines.replace("W100 W98", "W100 W99"), true));
  assert.throws(() => opening(s, lines.replace("L104 L105", "W104 W105"), true));
  assert.throws(() => opening(s, lines.replace("2 2027", "1 2027"), true));
  const open = opening(s, lines, true);
  const classic = randomUUID();
  await sql(
    "insert into leagues values ('" +
      classic +
      "','cup','active');insert into competition_knockout_configs(competition_id) values ('" +
      classic +
      "');update leagues set season_status='completed' where id='" +
      classic +
      "';",
  );
  for (const format of ["league", "friendly", "tournament", "council"]) {
    const legacy = randomUUID();
    await sql(
      "insert into leagues values ('" +
        legacy +
        "','" +
        (format === "council" ? "cup" : format) +
        "','active');insert into competition_knockout_configs(competition_id,template_key) values ('" +
        legacy +
        "','" +
        (format === "council" ? "council_two_division" : "ksw_standard") +
        "');",
    );
    assert.equal(await sql("select standard_cup_state('" + legacy + "') is null"), "t");
    await assert.rejects(sql("select apply_standard_cup('" + legacy + "',0,'{}')"), /stale_schedule/);
    await sql("update leagues set season_status='completed' where id='" + legacy + "'");
  }
  // Inject a late failure; no partial assignments or leaked matches.
  const broken = structuredClone(open);
  broken.bindings.at(-1).away = randomUUID();
  await assert.rejects(write(s, broken), /invalid_participants/);
  assert.equal((await state()).slots.length, 0);
  await race(open);
  assert.equal(s.slots.length, 80);
  assert.equal(s.slots.filter((f) => f.match).length, 64);
  assert.equal(ops.cupProgress(s.slots).finished, 0);
  assert.deepEqual(ops.organizerSummary(s), {
    matchCount: 80,
    completedMatchCount: 0,
    champion: null,
    runnerUp: null,
    thirdPlace: null,
  });
  const scheduleKeys = () => s.slots.map((f) => [f.ref, f.start, f.end, f.venue, f.node?.id]);
  assert.equal(
    s.slots
      .map((f) =>
        [f.ref, f.start.slice(0, 10), f.start.slice(11, 16), f.end.slice(11, 16), f.home, f.away, f.venue].join(
          " ",
        ),
      )
      .join("\n"),
    lines,
  );
  await assert.rejects(
    sql(`update matches set status='finished' where league_id='${id}'`),
    /organizer_schedule_locked/,
  );
  await assert.rejects(
    sql(`update leagues set season_status='completed' where id='${id}'`),
    /organizer_schedule_locked/,
  );
  assert.throws(() => ops.confirmedChange(s, approve));
  const edit = (ref, overrides) => {
    const f = get(ref);
    return { ref, date: f.start.slice(0, 10), from: f.start.slice(11, 16), to: f.end.slice(11, 16),
      venue: f.venue, ...overrides };
  };
  const amend = (...edits) => ({ type: "reschedule", edits, reason: "Venue change", confirm: true });
  const rawEdit = (ref, overrides) => {
    const { start, end, venue } = get(ref);
    return { ref, start, end, venue, ...overrides };
  };
  const rawAmend = (...amendments) => ({ amendments, reason: "Invalid test amendment" });
  const unchanged = (cmd, error) => assert.throws(() => ops.confirmedChange(s, cmd), error);
  const swap = amend(edit(1, { venue: "Field 2" }), edit(2, { venue: "Field 1" }));
  unchanged({ ...swap, reason: " " }, /เหตุผล/);
  unchanged({ ...swap, confirm: false }, /ตรวจรายการ/);
  unchanged(amend(edit(1, { date: "2027-02-30" })), /ตรวจวัน/);
  unchanged(amend(edit(1, { from: "08:25" })), /ตรวจวัน/);
  unchanged(amend(edit(1, { venue: "  " })), /ตรวจวัน/);
  unchanged(amend(edit(1, { venue: "field  2" })), /สนามซ้อน/);
  unchanged(amend(edit(1, { from: "11:30", to: "12:00", venue: "Field 6" })), /ทีมซ้อน/);
  unchanged(amend(edit(85, { to: "13:31" })), /คู่ต้นทาง/);
  unchanged(amend(edit(107, { from: "11:30", venue: "Field 6" })), /คู่ต้นทาง/);
  unchanged(amend(edit(86, { to: "17:45", venue: "Field 6" })), /คู่ต้นทาง/);
  unchanged(amend(...swap.edits, swap.edits[0]), /เลขคู่ซ้ำ/);
  await assert.rejects(sql("update standard_cup_slots set spec=spec where ref=1"), /organizer_schedule_locked/);
  await assert.rejects(write(s, rawAmend(rawEdit(1, { venue: "Field 6" }), rawEdit(2, { venue: "Field 3" }))), /schedule_conflict/);
  await assert.rejects(write(s, rawAmend(rawEdit(107, { start: "2027-01-10T11:15:00+07:00", venue: "Field 6" }))), /schedule_conflict/);
  await assert.rejects(write(s, rawAmend(rawEdit(1, { home: "E5" }))), /invalid_timing/);
  await assert.rejects(write(s, rawAmend(rawEdit(1, { end: get(1).start }))), /invalid_timing/);
  assert.deepEqual(await state(), s);
  assert.equal(await sql("select venue from matches where id='" + get(1).match.id + "'"), "Field 1");
  const identities = () => s.slots.map(({ ref, home, away, node, match }) => [ref, home, away, node, match]);
  const before = identities();
  const postponed = edit(86, { from: "13:35", to: "14:28", venue: "Field 6" });
  await race(ops.confirmedChange(s, amend(...swap.edits, postponed)));
  assert.deepEqual(identities(), before);
  assert.equal(get(1).venue, "Field 2");
  assert.equal(get(2).venue, "Field 1");
  assert.equal(get(86).match, null);
  assert.equal(get(86).start, "2027-01-09T13:35:00+07:00");
  const audit = JSON.parse(await sql("select decision from standard_cup_decisions where competition_id='" + id + "' and revision=" + s.revision));
  assert.equal(audit.reason, swap.reason);
  assert.equal(audit.amendments.length, 3);
  assert.deepEqual(audit.amendments[2], {
    ref: 86,
    before: { start: "2027-01-09T13:30:00+07:00", end: "2027-01-09T14:25:00+07:00", venue: "Field 1" },
    after: { start: get(86).start, end: get(86).end, venue: "Field 6" },
  });
  // A4/A5 level for seeds 1+2; B3/B4 level across the cutoff.
  for (const f of s.slots.filter((f) => f.kind === "group")) {
    const tie = (f.home === "A4" && f.away === "A5") || (f.home === "B3" && f.away === "B4");
    await run(score(f.ref, 0, tie ? 0 : 1));
  }
  assert.deepEqual(
    ops.qualification(s).ties.map((t) => t.label),
    ["A / 1", "A / 2", "B / 2"],
  );
  assert.throws(() => ops.confirmedChange(s, approve), /คำตัดสิน/);
  const team = (code) => s.teams.find((t) => t.name === "Team " + code).team_id;
  const choices = Object.fromEntries(
    ops.qualification(s).ties.map((t, i) => [t.key, team(["A5", "A4", "B4"][i])]),
  );
  assert.throws(() => ops.confirmedChange(s, { ...approve, choices }), /เหตุผล/);
  await race(ops.confirmedChange(s, { ...approve, choices, reason }));
  assert.equal(new Set(s.snapshot.map((t) => t.teamId)).size, 16);
  assert.equal(get(90).match.home_team_id, team("A5"));
  assert.equal(ops.officialStandings(s)[0].rows[0].team_id, team("A5"));
  assert.equal(ops.organizerSummary(s).completedMatchCount, 64);
  assert.equal(get(90).match.away_team_id, team("B4"));
  assert.equal(get(86).match.home_team_id, team("E4"));
  const kickoffAligned = () => sql("select (match_date=timestamptz '" + get(86).start + "' and venue='" +
    get(86).venue + "') from matches where id='" + get(86).match.id + "'");
  assert.equal(await kickoffAligned(), "t");
  const bound = identities();
  const lockedSeeds = s.snapshot;
  await run(amend(edit(86, { from: "13:40", to: "14:30", venue: "Field 7" })));
  assert.equal(await kickoffAligned(), "t");
  assert.equal(get(86).venue, "Field 7");
  assert.deepEqual(identities(), bound);
  assert.deepEqual(s.snapshot, lockedSeeds);
  const original = scheduleKeys();
  await assert.rejects(
    sql("update competition_knockout_configs set qualification_snapshot='[]' where competition_id='" + id + "'"),
    /organizer_schedule_locked/,
  );
  const approvedBefore = structuredClone(s.snapshot);
  const m90 = get(90).match.id;
  const reapprove = { ...score(46, 1, 0), confirm: true, reason, choices };
  assert.throws(() => ops.confirmedChange(s, { ...reapprove, confirm: false }));
  assert.ok(ops.proposeChange(s, reapprove).affected.includes(90));
  await run(reapprove);
  assert.equal(get(90).match.id, m90);
  assert.equal(get(90).match.home_team_id, team("A4"));
  assert.throws(() => ops.confirmedChange(s, score(86, 1, 1)), /จุดโทษ/);
  const frozen = structuredClone(s.snapshot);
  assert.notDeepEqual(frozen, approvedBefore);
  await run(score(86, 1, 1, { ph: 4, pa: 5 }));
  unchanged(amend(edit(86, { venue: "Field 8" })), /ยังไม่แข่ง/);
  await assert.rejects(write(s, rawAmend(rawEdit(107, { venue: "Field 8" }), rawEdit(86, { venue: "Field 8" }))), /played_dependency/);
  assert.deepEqual(await state(), s);
  assert.deepEqual(s.snapshot, frozen);
  assert.throws(() => ops.confirmedChange(s, { ...score(7, 3, 0), reason, confirm: true, choices }), /86/);
  for (const ref of [87, 88, 89, 90, 91, 94, 95]) await run(score(ref));
  for (const ref of [98, 99, 100, 101, 104, 105]) {
    const f = get(ref);
    assert.deepEqual(
      [f.match.home_team_id, f.match.away_team_id],
      [f.home, f.away].map((k) => get(+k.slice(1)).match.winner_team_id),
    );
    await run(score(ref));
  }
  const finalId = get(109).match.id,
    bronzeId = get(107).match.id;
  const flip = { ...score(104, 0, 2), confirm: true, reason };
  assert.deepEqual(ops.proposeChange(s, flip).affected, [107, 109]);
  await run(flip);
  assert.equal(get(107).match.id, bronzeId);
  assert.equal(get(109).match.id, finalId);
  assert.equal(get(107).match.home_team_id, get(104).match.home_team_id);
  assert.equal(get(109).match.home_team_id, get(104).match.away_team_id);
  await run(score(109));
  assert.throws(() => ops.confirmedChange(s, complete));
  await assert.rejects(write(s, { complete: true }), /unfinished_slot/);
  const revision = s.revision;
  assert.throws(() => ops.confirmedChange(s, { ...flip, score: score(104).score }), /109/);
  await assert.rejects(
    write(s, { bindings: [{ ref: 109, home: team("A4"), away: team("A5") }] }),
    /played_dependency/,
  );
  assert.equal((await state()).revision, revision);
  await run(score(107));
  assert.deepEqual(scheduleKeys(), original);
  await run(complete);
  assert.equal(s.completed, true);
  unchanged(amend(edit(107, { venue: "Field 9" })), /ตรวจรายการ/);
  assert.equal(ops.organizerSummary(s).completedMatchCount, 80);
  assert.equal(
    ops.organizerSummary(s).thirdPlace,
    s.teams.find((t) => t.team_id === get(107).match.winner_team_id).name,
  );
  assert.equal(
    ops.organizerSummary(s).champion,
    s.teams.find((t) => t.team_id === get(109).match.winner_team_id).name,
  );
  assert.equal(
    await sql(`select champion_team_id from competition_knockout_partitions where competition_id='${id}'`),
    get(109).match.winner_team_id,
  );
  assert.notEqual(ops.cupProgress(s.slots).third, ops.cupProgress(s.slots).champion);
  assert.equal(
    await sql(
      `select count(distinct m.id) from matches m join standard_cup_slots t on m.id=t.match_id where m.league_id='${id}' and m.venue=t.spec->>'venue' and m.match_date=(t.spec->>'start')::timestamptz`,
    ),
    "80",
  );
  assert.equal(await sql("select count(*) from matches"), "80");
  assert.equal(
    await sql("select count(*) from competition_bracket_nodes where linked_match_id is not null"),
    "15",
  );
  await run({ ...score(109, 2, 0), confirm: true, reason });
  assert.equal(s.completed, false);
  await run(complete);
  assert.equal(await sql(readFileSync("scripts/sql/verify_standard_cup.sql", "utf8"), "fixture"), "t|{}");
  assert.equal(
    await sql("select count(*) from standard_cup_decisions where decision->>'reason'='Official synthetic ruling'"),
    "4",
  );

  id = randomUUID();
  s = await seed([2, 2]);
  const tiny = ["A1 A2", "B1 B2", "@A1 @B2", "@B1 @A2", "W3 W4"]
    .map((pair, i) => i + 1 + " 2027-02-01 1" + i + ":00 1" + i + ":50 " + pair + " X")
    .join("\n");
  await write(s, opening(s, tiny, false));
  s = await state();
  await run(score(1));
  await run(score(2));
  await run(approve);
  await run(score(3));
  await run(score(4));
  await run(score(5));
  await run(complete);
  assert.ok(s.completed && !ops.cupProgress(s.slots).third);

  if (process.env.KSW_CUP_BROWSER === "1") {
    id = randomUUID();
    s = await seed([5, 5, 5, 5, 4, 4, 4, 4]);
    // Alphabetical fallback puts A4 first; the official ruling below must put KSW second.
    await sql("update teams set name='KSW A4' where id='" + team("A4") + "'");
    const local = {
      id,
      lines,
      write,
      tables: {},
      async refresh() {
        s = await state();
        this.current = s;
        for (const table of [
          "teams",
          "matches",
          "competition_groups",
          "competition_teams",
          "competition_knockout_configs",
          "competition_bracket_nodes",
          "competition_knockout_partitions",
        ]) {
          const filter =
            table === "teams"
              ? "id in (select team_id from competition_teams where competition_id='" + id + "')"
              : (table === "matches" ? "league_id" : "competition_id") + "='" + id + "'";
          this.tables[table] = JSON.parse(
            await sql("select coalesce(json_agg(t),'[]') from " + table + " t where " + filter),
          );
        }
      },
      async finishGroups() {
        for (const f of s.slots.filter((f) => f.kind === "group" && !ops.played(f)))
          await run(score(f.ref, 0, f.ref === 46 ? 0 : 1));
        await this.refresh();
        assert.equal(ops.qualification(s).standings[0].rows[0].team_name, "KSW A4");
      },
      async advance() {
        assert.equal(ops.officialStandings(s)[0].rows[1].team_name, "KSW A4");
        for (const ref of [86, 87, 88, 89, 90, 91, 94, 95, 98, 99, 100, 101, 104, 105]) await run(score(ref));
        await this.refresh();
      },
      async finish() {
        await run(score(107, 2, 2, { ph: 3, pa: 4 }));
        await run(score(109, 3, 1));
        await run(complete);
        await this.refresh();
      },
    };
    await local.refresh();
    (await import("./standard-cup.browser.mjs")).useLocalCluster(local);
    await import("./localization.browser.mjs");
    assert.ok(!process.exitCode, "Browser failed");
  }
});
