import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createCupDatabase } from "./lib/cup-database.mjs";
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
const read = (file) => readFileSync(file, "utf8");
const id = randomUUID();
const publicCenter = process.argv.includes("--public-center");
const scoreEntry = process.argv.includes("--score-entry");
const adminView = "admin_competition_register";
const metadata = "competition_admin_classifications";

test("register: guarded reads, classification allowlist and bounded page", async () => {
  let session = false,
    clients = 0;
  const actions = load("src/app/admin/competitions/register-actions.ts", {
    "@/lib/admin-server-auth": {
      requireAdminSession: () => {
        if (!session) throw Error("no session");
      },
    },
    "@/lib/supabase-admin": {
      getSupabaseAdmin: () => {
        clients++;
        return null;
      },
    },
    "@/lib/competition-format": { isCompetitionType: () => false },
    "./register-model": { pageSize: 20 },
  });
  await assert.rejects(actions.readRegister({ page: 1 }), /no session/);
  await assert.rejects(actions.classifyCompetition(id, "real"), /no session/);
  session = true;
  for (const kind of ["unknown", "REAL", "test ", null])
    assert.equal(await actions.classifyCompetition(id, kind), false);
  assert.equal(await actions.classifyCompetition("bad-id", "test"), false);
  assert.equal(clients, 0);
});

test("competition register: isolated RLS, active teams, current league version, 36 teams / 80 slots", async (t) => {
  const sql = await createCupDatabase(t);
  const admin = (q) => sql(q, "fixture");
  const legacy = randomUUID(),
    team = randomUUID(),
    other = randomUUID();
  await admin(`
    alter table leagues add name text, add season text, add slug text, add short_description text,
      add description text, add cover_image_url text, add edition_number int, add start_date date,
      add end_date date, add location text, add location_maps_url text, add display_order int,
      add is_active boolean, add is_featured boolean, add is_published boolean, add created_at timestamptz;
    alter table matches add league_fixture_version int;
    create table competition_league_configs(competition_id uuid primary key,template_key text,fixture_version int);
    grant select on competition_league_configs to service_role;
    insert into leagues(id,competition_type,season_status,name) values
      ('${legacy}','league','active','test league'), ('${id}','cup','active','Demo Cup');
    insert into competition_league_configs values ('${legacy}','standard_league',2);
    insert into teams values ('${team}','Alpha'), ('${other}','Beta');
    insert into competition_teams(competition_id,team_id,is_active) values ('${legacy}','${team}',true),('${legacy}','${other}',false);
    insert into matches(league_id,home_team_id,away_team_id,league_fixture_version,status,home_score,away_score)
      values ('${legacy}','${team}','${other}',1,'finished',1,2), ('${legacy}','${team}','${other}',2,'finished',0,0),
             ('${legacy}','${other}','${team}',2,'scheduled',null,null);
    insert into competition_knockout_configs(competition_id) values ('${id}');
    ${read("supabase/migrations/20261218103000_competition_admin_register.sql")}
  `);
  const rows = async (table, condition = "true") =>
    JSON.parse(await sql("select coalesce(json_agg(t),'[]') from " + table + " t where " + condition));
  const register = async (key) => (await rows(adminView, "id='" + key + "'"))[0];
  assert.equal((await register(legacy)).classification, "unknown");
  assert.equal((await register(legacy)).team_count, 1);
  assert.deepEqual((await register(legacy)).progress, { total: 2, finished: 1 });
  assert.equal((await register(id)).progress.total, 0);
  for (const role of ["anon", "authenticated"]) {
    await assert.rejects(sql("select * from " + adminView, role), /permission denied/);
    await assert.rejects(sql("select * from " + metadata, role), /permission denied/);
    await assert.rejects(
      sql("insert into " + metadata + " values ('" + legacy + "','test')", role),
      /permission denied/,
    );
  }
  await assert.rejects(sql("insert into " + metadata + " values ('" + legacy + "','bad')"), /check constraint/);
  await sql("insert into " + metadata + " values ('" + legacy + "','real')");
  assert.equal((await register(legacy)).classification, "real");
  await sql("update " + metadata + " set classification='test' where competition_id='" + legacy + "'");
  assert.equal((await register(legacy)).classification, "test");
  const empty = randomUUID();
  await sql(
    `insert into leagues(id) values ('${empty}');insert into ${metadata} values ('${empty}','test'); delete from leagues where id='${empty}'`,
  );
  assert.equal((await rows(metadata)).length, 1);
  let seed = "";
  for (const [i, size] of [5, 5, 5, 5, 4, 4, 4, 4].entries()) {
    const gid = randomUUID(),
      letter = schedule.groupCode(i);
    seed += `insert into competition_groups(id,competition_id,name,sort_order) values ('${gid}','${id}','${letter}',${i});`;
    for (let n = 1; n <= size; n++) {
      const tid = randomUUID();
      seed += `insert into teams values('${tid}','Team ${letter + n}');insert into competition_teams(competition_id,team_id,group_id,display_order) values('${id}','${tid}','${gid}',${n});`;
    }
  }
  if (publicCenter) {
    const clubs = ["สายน้ำ", "ริมคลอง", "นครเหนือ", "ภูผา", "อรุณ", "วายุ", "ชลธาร", "ปทุม"];
    const special = { E1:"KSW L.C.", E2:"ธารานคร ยูไนเต็ด", A1:"สโมสรฟุตบอลมิตรภาพแห่งลุ่มแม่น้ำเจ้าพระยา",
      A2:"Riverside International Football Association" };
    seed = seed.replace(/Team ([A-H])([1-5])/g, (_, letter, n) =>
      special[letter+n] ?? clubs[letter.charCodeAt(0)-65]+" "+["ซิตี้","ยูไนเต็ด","เอฟซี","สปอร์ต","คลับ"][n-1]);
  }
  if (scoreEntry) {
    seed = seed.replace("Team E1", "ชมรมทนายความฟุตบอลกรุงเทพมหานคร")
      .replace("Team E2", "AuroraUnitedFootballAcademy")
      .replace("Team F2", "Athletic Football Club International");
  }
  await sql(seed);
  const state = async () => JSON.parse(await sql(`select standard_cup_state('${id}')`));
  const current = await state();
  const write = (s, change) =>
    sql(
      `select apply_standard_cup('${id}',${Number(s.revision)},'${JSON.stringify(change).replaceAll("'", "''")}'::jsonb)`,
    );
  const program = read("scripts/fixtures/standard-cup-87.txt").trim();
  // Keep the public fixture inside the Bangkok announcement window throughout the year.
  const future = Date.now() + 7 * 3600000;
  const publicProgram = program.replace(/2027-01-(08|09|10)/g, (_, day) =>
    new Date(future + (Number(day) - 1) * 86400000).toISOString().slice(0, 10));
  await write(
    current,
    ops.openingPayload(
      current,
      publicCenter && !process.argv.includes("--share-preview") ? publicProgram : program,
      true,
      schedule.drawMap(current).map((t) => t.team_id),
      randomUUID,
    ),
  );
  const projected = await register(id);
  assert.deepEqual(
    [projected.team_count, projected.group_count, projected.progress],
    [36, 8, { finished: 0, total: 80 }],
  );
  const s = await state();
  assert.equal(s.slots.filter((f) => f.match).length, 64);
  const score = { type: "score", score: { ref: 2, home: 2, away: 1 } };
  if (!publicCenter) await write(s, ops.confirmedChange(s, score));
  assert.deepEqual((await register(id)).progress, { finished: publicCenter ? 0 : 1, total: 80 });
  assert.equal(await admin(read("scripts/sql/verify_competition_admin_register.sql")), "t|{}");
  if (!process.argv.includes("--competition-center") && !publicCenter) return;
  const cup = {
    id,
    write,
    tables: {},
    async play(change) {
      await write(this.current, ops.confirmedChange(this.current, change));
      await this.refresh();
    },
    // Advance only the disposable fixture to exercise bound knockout and placement inputs.
    async advanceTo(ref) {
      let next = await state();
      while (!next.slots.find((f) => f.ref === ref).match) {
        const slot = next.slots.find((f) => f.match && !ops.played(f));
        if (!slot) {
          assert.equal(next.snapshot.length, 0);
          assert.equal(ops.qualification(next).ties.length, 0);
          await write(next, ops.confirmedChange(next, { type: "approve", confirm: true }));
        } else {
          const [home, away] = slot.kind !== "group" ? [1, 0] : slot.home < slot.away
            ? [9 - Number(slot.home.at(-1)), 0] : [0, 9 - Number(slot.away.at(-1))];
          await write(next, ops.confirmedChange(next, { type: "score", score: { ref: slot.ref, home, away } }));
        }
        next = await state();
      }
      await this.refresh();
    },
    async refresh() {
      this.current = await state();
      this.metrics = await register(id);
      for (const key of [
        "teams",
        "matches",
        "competition_groups",
        "competition_teams",
        "competition_knockout_configs",
        "competition_bracket_nodes",
        "competition_knockout_partitions",
      ])
        this.tables[key] = await rows(
          key,
          key === "teams"
            ? "id in (select team_id from competition_teams where competition_id='" + id + "')"
            : (key === "matches" ? "league_id" : "competition_id") + "='" + id + "'",
        );
    },
  };
  await cup.refresh();
  if (publicCenter) (await import("./public-competition-center.browser.mjs")).bind(cup);
  else (await import("./competition-center.browser.mjs")).bind(cup);
  await import("./localization.browser.mjs");
  assert.ok(!process.exitCode);
  const publicFinished = ["--announcement-cta","--share-preview","--sponsor-grid"].some(flag=>process.argv.includes(flag)) ? 0 : 80;
  assert.deepEqual((await register(id)).progress, { finished: publicCenter ? publicFinished : scoreEntry ? 79 : process.argv.includes("--cup-filters") ? 1 : 2, total: 80 });
});
