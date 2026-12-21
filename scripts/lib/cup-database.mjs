import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { join } from "node:path";

const dir = "supabase/migrations/";
const migration = (prefix) => readFileSync(dir + readdirSync(dir).find((f) => f.startsWith(prefix + "_")), "utf8");

// Always create our own temporary cluster. Never use a connection string, inherited PG*
// settings, network listener, hosted service, or an existing data directory.
export async function createCupDatabase(t) {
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
  return sql;
}
