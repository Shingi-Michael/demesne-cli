import { Database } from "bun:sqlite";
import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { databaseTool, findDatabases, oneStatement, readOnlyStatement, shapeChanges, shownAddress, staysInTransaction } from "../src/database.ts";
import { publishesOutside } from "../src/engine.ts";
import { PermissionBroker } from "../src/permissions.ts";

const folders: string[] = [];
afterEach(() => { for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true }); });

/// A project with a Postgres address in .env and a SQLite file Prisma points at.
function project(): string {
  const root = mkdtempSync(join(tmpdir(), "demesne-db-test-"));
  folders.push(root);
  mkdirSync(join(root, "prisma"));
  writeFileSync(join(root, ".env"), `# local\nDATABASE_URL="postgresql://dev:s3cret@localhost:5432/shop"\nOTHER=1\n`);
  writeFileSync(join(root, "prisma", "schema.prisma"), `datasource db {\n  provider = "sqlite"\n  url      = "file:./dev.db"\n}\n`);
  const db = new Database(join(root, "prisma", "dev.db"));
  db.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL, password_hash TEXT);
    CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id), total REAL);
    CREATE INDEX orders_user ON orders(user_id);
    INSERT INTO users (email, password_hash) VALUES ('ann@example.com', 'x1'), ('bo@example.com', 'x2');
    INSERT INTO orders (user_id, total) VALUES (1, 12.5), (1, 3), (2, 40);`);
  db.close();
  return root;
}

const context = (root: string) => ({ workspaceRoot: root, signal: new AbortController().signal });
const run = async (root: string, input: Record<string, unknown>) => JSON.parse(await databaseTool().execute(input, context(root)));

test("finds the databases a project points at, best first, without showing passwords", async () => {
  const root = project();
  const found = findDatabases(root);
  expect(found.map((one) => [one.name, one.kind, one.where])).toEqual([["DATABASE_URL", "postgres", "this computer"], ["prisma", "sqlite", "this computer"]]);
  const listed = await run(root, { action: "list" });
  expect(JSON.stringify(listed)).not.toContain("s3cret");
  expect(listed.databases[0].address).toContain("localhost:5432/shop");
  expect(shownAddress("postgres://u:pw@db.example.com/app")).not.toContain("pw");
});

test("schema, query and explain read a SQLite database and hide secret columns", async () => {
  const root = project();
  const schema = await run(root, { action: "schema", database: "prisma" });
  expect(schema.schema.map((one: { table: string }) => one.table)).toEqual(["orders", "users"]);
  const orders = schema.schema[0];
  expect(orders.rows).toBe(3);
  expect(orders.foreign_keys).toEqual(["user_id → users.id"]);
  expect(orders.indexes[0]).toContain("orders_user (user_id)");
  const rows = await run(root, { action: "query", database: "prisma", sql: "SELECT * FROM users ORDER BY id;", limit: 1 });
  expect(rows.columns).toEqual(["id", "email", "password_hash"]);
  expect(rows.rows).toEqual([[1, "ann@example.com", "(hidden)"]]);
  expect(rows.more).toContain("more rows");
  const plan = await run(root, { action: "explain", database: "prisma", sql: "SELECT * FROM orders WHERE user_id = 1" });
  expect(plan.plan.join("\n")).toContain("orders_user");
});

test("a read can never write, and takes one statement", async () => {
  const root = project();
  await expect(run(root, { action: "query", database: "prisma", sql: "DELETE FROM users" })).rejects.toThrow("READ_ONLY");
  await expect(run(root, { action: "query", database: "prisma", sql: "SELECT 1; DELETE FROM users" })).rejects.toThrow("ONE_STATEMENT");
  await expect(run(root, { action: "query", database: "prisma", sql: "WITH gone AS (DELETE FROM users RETURNING *) SELECT * FROM gone" })).rejects.toThrow();
  expect(readOnlyStatement("select set_config('transaction_read_only', 'off', true)")).toBe(false);
  expect(readOnlyStatement("PRAGMA journal_mode = DELETE")).toBe(false);
  expect(readOnlyStatement("pragma table_info(users)")).toBe(true);
  expect(oneStatement("select ';' as semi;")).toBe("select ';' as semi");
  const count = new Database(join(root, "prisma", "dev.db"));
  expect((count.query("SELECT count(*) AS n FROM users").get() as { n: number }).n).toBe(2);
  count.close();
});

test("try shows what a migration would change on a copy and keeps nothing", async () => {
  const root = project();
  const file = join(root, "prisma", "dev.db");
  const before = readFileSync(file);
  const tried = await run(root, { action: "try", database: "prisma", sql: "ALTER TABLE users ADD COLUMN age INTEGER; UPDATE users SET age = 30; DROP INDEX orders_user; CREATE TABLE tags (id INTEGER, name TEXT);" });
  expect(tried.would_change).toEqual(["users: added column age INTEGER", "added table tags (id INTEGER, name TEXT)", "dropped index orders_user"]);
  expect(tried.rows_touched).toBe(2);
  expect(tried.kept).toBe("nothing");
  expect(readFileSync(file).equals(before)).toBe(true);
  const broken = await run(root, { action: "try", database: "prisma", sql: "ALTER TABLE nowhere ADD COLUMN x" });
  expect(broken.failed).toContain("nowhere");
  await expect(run(root, { action: "try", database: "prisma", sql: "UPDATE users SET email = 'x'; COMMIT;" })).rejects.toThrow("NOT_UNDOABLE");
  expect(staysInTransaction("UPDATE t SET a = CASE WHEN b THEN 1 ELSE 2 END")).toBe(true);
});

test("names a missing database and a missing statement", async () => {
  const root = project();
  await expect(run(root, { action: "schema", database: "nope" })).rejects.toThrow("DATABASE_URL, prisma");
  await expect(run(root, { action: "query", database: "prisma" })).rejects.toThrow("MISSING_SQL");
  await expect(run(root, { action: "schema", database: "prisma", table: "carts" })).rejects.toThrow("orders, users");
});

test("shapeChanges says changed columns plainly", () => {
  const before = new Map([["users", ["id integer", "name text"]]]);
  const after = new Map([["users", ["id integer", "name text not null"]]]);
  expect(shapeChanges(before, after)).toEqual(["users: changed name text → name text not null"]);
  expect(shapeChanges(before, before)).toEqual(["no tables, columns or indexes changed"]);
});

test("reading is granted per database; a try asks every time, even when everything is allowed", async () => {
  const broker = new PermissionBroker();
  const waiter = broker.wait("p", "t", "s", "database", JSON.stringify({ action: "query", database: "prisma", sql: "select 1" }), new AbortController().signal);
  broker.resolve("p", "allow_session");
  await waiter;
  expect(broker.preapproved("s", "database", { action: "schema", database: "prisma" })).toBe(true);
  expect(broker.preapproved("s", "database", { action: "query", database: "DATABASE_URL" })).toBe(false);
  expect(broker.preapproved("s", "database", { action: "try", database: "prisma", sql: "drop table users" })).toBe(false);
  expect(publishesOutside("database", { action: "try" })).toBe(true);
  expect(publishesOutside("database", { action: "query" })).toBe(false);
  expect(databaseTool().permission({ action: "list" })).toBeNull();
});

// A real Postgres, when one is given: DEMESNE_TEST_POSTGRES=postgres://user@localhost:5432/db
describe.skipIf(!process.env.DEMESNE_TEST_POSTGRES)("on Postgres", () => {
  const address = process.env.DEMESNE_TEST_POSTGRES ?? "";
  const pgProject = () => {
    const root = mkdtempSync(join(tmpdir(), "demesne-pg-test-"));
    folders.push(root);
    writeFileSync(join(root, ".env"), `DATABASE_URL=${address}\n`);
    return root;
  };
  test("reads, explains, and tries a change that is rolled back", async () => {
    const root = pgProject();
    const name = `demesne_test_${Date.now()}`;
    const { SQL } = await import("bun");
    const sql = new SQL(address);
    await sql.unsafe(`CREATE TABLE ${name} (id serial primary key, email text not null, api_token text); INSERT INTO ${name} (email, api_token) VALUES ('a@b.c', 't')`);
    try {
      const rows = await run(root, { action: "query", sql: `select * from ${name}` });
      expect(rows.rows).toEqual([[1, "a@b.c", "(hidden)"]]);
      await expect(run(root, { action: "query", sql: `with d as (delete from ${name} returning *) select * from d` })).rejects.toThrow("READ_ONLY");
      const schema = await run(root, { action: "schema", table: name });
      expect(schema.schema[0].columns[1]).toBe("email text not null");
      const tried = await run(root, { action: "try", sql: `ALTER TABLE ${name} ADD COLUMN age int; UPDATE ${name} SET age = 1;` });
      expect(tried.would_change).toEqual([`${name}: added column age integer`]);
      expect(tried.rows_touched).toBe(1);
      const after = await sql`select column_name from information_schema.columns where table_name = ${name}`;
      expect(after.map((row: { column_name: string }) => row.column_name)).not.toContain("age");
    } finally { await sql.unsafe(`DROP TABLE ${name}`); await sql.close(); }
  });
});
