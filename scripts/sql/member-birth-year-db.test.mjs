// Disposable synthetic cluster, private Unix socket, no inherited connection settings.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

const migration = resolve("supabase/migrations/20261227000100_expand_member_birth_year_range.sql");
const name = "club_members_birth_year_be_check";

test("birth-year expansion fails safely, preserves member data and supports isolated recovery", t => {
  const root = mkdtempSync(join(tmpdir(), "ksw-year-"));
  const data = join(root, "pg");
  const run = (tool, ...args) => execFileSync(join(process.env.PG_BINDIR || "", tool), args, {
    env: { PATH: process.env.PATH, HOME: root, LC_ALL: "C" },
    encoding: "utf8", stdio: "pipe", timeout: 30000,
  }).trim();
  let started = false;
  t.after(() => {
    if (started) run("pg_ctl", "-D", data, "-m", "fast", "-w", "stop");
    rmSync(root, { recursive: true, force: true });
  });
  run("initdb", "-D", data, "-U", "fixture", "--no-locale", "-E", "UTF8", "-A", "trust");
  run("pg_ctl", "-D", data, "-l", join(root, "pg.log"), "-o",
    `-k ${root} -c listen_addresses='' -c unix_socket_permissions=0700`, "-w", "start");
  started = true;

  const connection = ["-h", root, "-U", "fixture"];
  const psql = (db, ...args) => run("psql", ...connection, "-d", db, "-XqAt", "-v", "ON_ERROR_STOP=1", ...args);
  const sql = (statement, db = "postgres") => psql(db, "-c", statement);
  const migrate = () => psql("postgres", "-f", migration);
  const rule = `select convalidated, pg_get_expr(conbin, conrelid) from pg_constraint
    where conrelid = 'club_members'::regclass and conname = '${name}'`;
  const snapshot = "select id, birth_year_be, is_active, photo_url from club_members order by id";
  const permissions = `select relrowsecurity, has_column_privilege('anon','club_members','birth_year_be','select'),
    has_column_privilege('anon','club_members','id','select') from pg_class where oid='club_members'::regclass`;
  sql(`create role anon;
    create table club_members(id int primary key, birth_year_be integer, is_active boolean, photo_url text);
    alter table club_members enable row level security;
    create policy active_only on club_members for select using (is_active);
    grant select(id) on club_members to anon;
    insert into club_members values (1,2510,true,'fixture'), (2,2545,false,null), (3,null,true,null);
    alter table club_members add constraint ${name}
      check (birth_year_be is null or birth_year_be between 2510 and 2545) not valid;`);
  const before = sql(snapshot), previous = sql(rule);
  assert.match(previous, /^f\|.*2510.*2545/);
  assert.equal(sql(permissions), "t|f|t");
  assert.throws(() => sql("update club_members set birth_year_be=2508 where id=1"), /birth_year_be_check/);
  const archive = join(root, "before.dump");
  run("pg_dump", ...connection, "-Fc", "-f", archive, "postgres");

  migrate();
  assert.equal(sql(snapshot), before);
  assert.equal(sql(permissions), "t|f|t");
  assert.equal(sql("set role anon; select id from club_members order by id"), "1\n3");
  assert.match(sql(rule), /^t\|.*2508.*2545/);
  assert.throws(migrate, /Unexpected club_members birth year constraint/);

  for (const year of [2508, 2509, 2510, 2545, null]) {
    sql(`insert into club_members(id,birth_year_be) values (10,${year})`);
    assert.equal(sql(`update club_members set birth_year_be=${year} where id=1 returning birth_year_be`),
      String(year ?? ""));
    sql("delete from club_members where id=10");
  }
  for (const year of [2507, 2546]) {
    assert.throws(() => sql(`insert into club_members(id,birth_year_be) values (10,${year})`), /birth_year_be_check/);
    assert.throws(() => sql(`update club_members set birth_year_be=${year} where id=1`), /birth_year_be_check/);
  }
  sql("update club_members set birth_year_be=2509 where id=1");
  assert.throws(() => sql("alter table club_members add check (birth_year_be between 2510 and 2545)"),
    /violated by some row/);

  sql("create database recovered");
  run("pg_restore", ...connection, "--exit-on-error", "-d", "recovered", archive);
  assert.equal(sql(snapshot, "recovered"), before);
  assert.equal(sql(rule, "recovered"), previous);
  assert.equal(sql(permissions, "recovered"), "t|f|t");

  // A legacy NOT VALID constraint can hide invalid old data. Never repair it implicitly.
  sql(`alter table club_members drop constraint ${name};
    update club_members set birth_year_be=2507 where id=1;
    alter table club_members add constraint ${name}
      check (birth_year_be is null or birth_year_be between 2510 and 2545) not valid;`);
  const invalid = sql(snapshot);
  assert.throws(migrate, /violated by some row/);
  assert.equal(sql(rule), previous);
  assert.equal(sql(snapshot), invalid);
});
