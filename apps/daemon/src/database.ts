import { Database } from "bun:sqlite";
import { SQL } from "bun";
import { closeSync, copyFileSync, existsSync, mkdtempSync, openSync, readdirSync, readFileSync, readSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { isRecord } from "@demesne/protocol";
import { toolError, type AgentTool } from "./tools.ts";

/// Database look: the model reads the project's own database the way it reads
/// its code. It finds the databases a project points at (a DATABASE_URL in
/// .env, Prisma's or Drizzle's config, a SQLite file in the folder), and then:
///
///   - schema: the tables, their columns, keys and indexes, and rough sizes;
///   - query: one read-only SQL statement, a page of rows back;
///   - explain: how the database would run a query, to find why it is slow;
///   - try: a migration run and then undone, to show what it would change
///     (tables and columns added, dropped or altered, rows touched) without
///     keeping any of it.
///
/// Reading can never write: SQLite opens the file read-only, Postgres runs the
/// statement inside a READ ONLY transaction that is rolled back. A try runs on
/// a copy of a SQLite file, or inside a Postgres transaction that is always
/// rolled back, and it asks every time. Passwords in an address never reach
/// the model, and values in columns named like secrets come back hidden.
///
/// Read more:
///  - SQLite's query planner and EXPLAIN QUERY PLAN: https://www.sqlite.org/eqp.html
///  - Postgres EXPLAIN, reading a plan: https://www.postgresql.org/docs/current/using-explain.html
///  - Transactional DDL (why a Postgres migration can be tried and undone): https://wiki.postgresql.org/wiki/Transactional_DDL_in_PostgreSQL:_A_Competitive_Analysis
///  - Postgres read-only transactions: https://www.postgresql.org/docs/current/sql-set-transaction.html
///  - Bun's SQLite and SQL clients: https://bun.sh/docs/api/sqlite · https://bun.sh/docs/api/sql

export const DATABASE_TOOL = "database";
export const DATABASE_ACTIONS = ["list", "schema", "query", "explain", "try"] as const;
type Action = typeof DATABASE_ACTIONS[number];

export interface FoundDatabase {
  /// What the model calls it: the env key (DATABASE_URL) or the file's path in the project.
  name: string;
  kind: "sqlite" | "postgres";
  /// A SQLite file's full path, or a Postgres address (with its password).
  target: string;
  /// Where it was found, for the person: ".env", "prisma/schema.prisma", the file itself.
  from: string;
  /// On this computer (a file, localhost), or another machine's host.
  where: string;
}

const MAX_ROWS = 200, DEFAULT_ROWS = 50, CELL_CHARS = 300;
const STATEMENT_TIMEOUT_MS = 15_000;
const SECRET_COLUMN = /pass(word)?|secret|token|api[-_]?key|salt|hash(ed)?_?pass|private[-_]?key|otp|session[-_]?id/i;
const SKIP_DIRS = new Set(["node_modules", ".git", ".demesne", "dist", "build", ".next", ".nuxt", ".svelte-kit", ".turbo", "target", "vendor", ".venv", "venv", "__pycache__", "coverage"]);
const ENV_FILES = [".env", ".env.local", ".env.development", ".env.development.local"];

/// The project's databases, best first: env addresses, then config files, then SQLite files found in the folder.
export function findDatabases(root: string): FoundDatabase[] {
  const found: FoundDatabase[] = [];
  const add = (one: FoundDatabase | null) => { if (one && !found.some((other) => other.kind === one.kind && other.target === one.target)) found.push(one); };
  const env: Record<string, string> = {};
  for (const file of ENV_FILES) {
    const text = readText(join(root, file));
    if (text === null) continue;
    for (const [key, value] of parseEnv(text)) {
      env[key] = value;
      if (/(^|_)(DATABASE|DB|POSTGRES|PG|SQLITE)(_[A-Z0-9]+)*_(URL|URI|PATH|FILE)$|^DATABASE_URL$/.test(key)) add(fromAddress(key, value, root, file));
    }
  }
  // Prisma: datasource db { url = env("X") or "file:./dev.db" }; a file url is relative to the schema.
  for (const schema of ["prisma/schema.prisma", "schema.prisma"]) {
    const text = readText(join(root, schema));
    if (text === null) continue;
    const url = /datasource\s+\w+\s*\{[^}]*?\burl\s*=\s*(?:env\(\s*"([^"]+)"\s*\)|"([^"]+)")/s.exec(text);
    if (!url) continue;
    const value = url[1] ? env[url[1]] : url[2];
    if (value) add(fromAddress(url[1] ?? "prisma", value, value.startsWith("file:") ? dirname(join(root, schema)) : root, schema, root));
  }
  // Drizzle: dbCredentials: { url: "…" }.
  for (const config of ["drizzle.config.ts", "drizzle.config.js", "drizzle.config.mjs"]) {
    const text = readText(join(root, config));
    const url = text && /dbCredentials\s*:\s*\{[^}]*?\burl\s*:\s*["'`]([^"'`]+)["'`]/s.exec(text);
    if (url) add(fromAddress("drizzle", url[1]!, root, config));
  }
  for (const file of sqliteFiles(root)) add({ name: relative(root, file), kind: "sqlite", target: file, from: "the project folder", where: "this computer" });
  return found;
}

function readText(path: string): string | null {
  try { return statSync(path).size < 512 * 1024 ? readFileSync(path, "utf8") : null; } catch { return null; }
}

/// KEY=value lines of a .env file, quotes taken off, comments and exports skipped.
export function parseEnv(text: string): [string, string][] {
  const out: [string, string][] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(raw);
    if (!line) continue;
    let value = line[2]!.trim();
    const quoted = /^(["'`])(.*)\1/.exec(value);
    value = quoted ? quoted[2]! : value.replace(/\s+#.*$/, "");
    if (value) out.push([line[1]!, value]);
  }
  return out;
}

/// A database from an address: postgres://… or a SQLite file (file:./dev.db, sqlite:data.db, ./data.sqlite).
function fromAddress(name: string, value: string, base: string, from: string, root = base): FoundDatabase | null {
  if (/^postgres(ql)?:\/\//i.test(value)) {
    let host = "";
    try { host = new URL(value).hostname; } catch { return null; }
    return { name, kind: "postgres", target: value, from, where: localHost(host) ? "this computer" : host };
  }
  const file = value.replace(/^(file|sqlite3?):(\/\/)?/i, "").replace(/\?.*$/, "");
  if (!/\.(db|sqlite3?|db3)$/i.test(file) && !/^(file|sqlite3?):/i.test(value)) return null;
  const path = resolve(base, file);
  if (!isSqlite(path)) return null;
  const inside = relative(root, path);
  return { name, kind: "sqlite", target: path, from, where: inside.startsWith("..") ? path : "this computer" };
}

const localHost = (host: string) => !host || host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]" || host.startsWith("/") || host.endsWith(".localhost");

function isSqlite(path: string): boolean {
  let fd: number | undefined;
  try {
    fd = openSync(path, "r");
    const head = Buffer.alloc(16);
    return readSync(fd, head, 0, 16, 0) === 16 && head.toString("latin1") === "SQLite format 3\0";
  } catch { return false; } finally { if (fd !== undefined) closeSync(fd); }
}

function sqliteFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 3 || out.length >= 8) return;
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith(".")) walk(join(dir, entry.name), depth + 1); }
      else if (/\.(db|sqlite3?|db3)$/i.test(entry.name) && isSqlite(join(dir, entry.name))) out.push(join(dir, entry.name));
    }
  };
  walk(root, 0);
  return out;
}

/// An address as the model may see it: the password gone.
export function shownAddress(target: string): string {
  try { const url = new URL(target); if (url.password) url.password = "•••"; return url.toString(); } catch { return target.replace(/:[^:@/]+@/, ":•••@"); }
}

/// One statement, and only one: a ";" that ends the text is fine, a second statement is not.
export function oneStatement(sql: string): string {
  let text = sql.trim();
  // Strip comments and string literals before looking for a second statement.
  const bare = text.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/'(?:[^']|'')*'/g, "''").replace(/"(?:[^"]|"")*"/g, "\"\"").replace(/\$(\w*)\$[\s\S]*?\$\1\$/g, "$$$$").trim().replace(/;\s*$/, "");
  if (bare.includes(";")) throw toolError("ONE_STATEMENT", "query and explain take one statement", "send the statements one at a time");
  return text.replace(/;\s*$/, "");
}

const bareSql = (sql: string) => sql.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/'(?:[^']|'')*'/g, "''").toLowerCase();

/// A change to try must stay inside the transaction it runs in: no statement of its own may end or start one.
export function staysInTransaction(sql: string): boolean {
  return !bareSql(sql).split(";").some((statement) => /^\s*(commit|end|rollback|abort|begin|start\s+transaction|savepoint|release|prepare\s+transaction|vacuum|attach|detach)\b/.test(statement));
}

/// Statements a read may run: SELECT, WITH, VALUES, SHOW, TABLE, PRAGMA reads, EXPLAIN.
export function readOnlyStatement(sql: string): boolean {
  const head = sql.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "").trim().toLowerCase();
  if (/^pragma\s+\w+\s*=/.test(head)) return false;
  // Functions that would step outside the read: changing the transaction, other servers, the server's own files.
  if (/\b(set_config|dblink\w*|lo_\w+|pg_read_\w+|pg_ls_\w+|pg_terminate_backend|pg_cancel_backend)\s*\(/.test(bareSql(head))) return false;
  return /^(select|with|values|show|table|pragma|explain)\b/.test(head);
}

type Row = Record<string, unknown>;

/// A cell as the model sees it: long text cut, bytes counted, secrets hidden.
function cell(column: string, value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (SECRET_COLUMN.test(column) && value !== "") return "(hidden)";
  if (value instanceof Uint8Array) return `(${value.byteLength} bytes)`;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "object") { const text = JSON.stringify(value); return text.length > CELL_CHARS ? `${text.slice(0, CELL_CHARS - 1)}…` : value; }
  if (typeof value === "string" && value.length > CELL_CHARS) return `${value.slice(0, CELL_CHARS - 1)}… (${value.length} chars)`;
  return value;
}

function table(rows: Row[], limit: number): { columns: string[]; rows: unknown[][]; more?: string } {
  const columns = rows[0] ? Object.keys(rows[0]) : [];
  return { columns, rows: rows.slice(0, limit).map((row) => columns.map((column) => cell(column, row[column]))),
    ...(rows.length > limit ? { more: `more rows than the ${limit} shown; narrow it with WHERE or LIMIT, or raise limit (up to ${MAX_ROWS})` } : {}) };
}

/// What one database can do: read its schema, run a read, explain, and try a change.
interface Engine {
  schema(table?: string): Promise<unknown>;
  query(sql: string, limit: number): Promise<{ columns: string[]; rows: unknown[][]; more?: string }>;
  explain(sql: string, analyze: boolean): Promise<string[]>;
  /// Runs the change where it is undone afterwards; says what it changed.
  try(sql: string): Promise<{ changed: string[]; rows_touched: number; failed?: string }>;
  close(): Promise<void>;
}

// ——— SQLite ———

function sqliteSchema(db: Database, only?: string): unknown {
  const tables = db.query("SELECT name, type, sql FROM sqlite_schema WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as { name: string; type: string; sql: string }[];
  const pick = only ? tables.filter((one) => one.name.toLowerCase() === only.toLowerCase()) : tables;
  if (only && !pick.length) throw toolError("NO_TABLE", `no table named ${only}`, `the tables are ${tables.map((one) => one.name).slice(0, 40).join(", ")}`);
  return pick.map((one) => {
    const quoted = `"${one.name.replace(/"/g, "\"\"")}"`;
    const columns = (db.query(`PRAGMA table_info(${quoted})`).all() as { name: string; type: string; notnull: number; dflt_value: unknown; pk: number }[])
      .map((c) => `${c.name} ${c.type || "any"}${c.pk ? " primary key" : ""}${c.notnull ? " not null" : ""}${c.dflt_value !== null ? ` default ${c.dflt_value}` : ""}`);
    const keys = (db.query(`PRAGMA foreign_key_list(${quoted})`).all() as { from: string; table: string; to: string }[]).map((k) => `${k.from} → ${k.table}.${k.to ?? "id"}`);
    const indexes = (db.query(`PRAGMA index_list(${quoted})`).all() as { name: string; unique: number }[])
      .map((index) => `${index.name}${index.unique ? " unique" : ""} (${(db.query(`PRAGMA index_info("${index.name.replace(/"/g, "\"\"")}")`).all() as { name: string }[]).map((c) => c.name).join(", ")})`);
    let rows: number | undefined;
    if (one.type === "table") try { rows = (db.query(`SELECT count(*) AS n FROM ${quoted}`).get() as { n: number }).n; } catch { /* a virtual table */ }
    return { table: one.name, ...(one.type === "view" ? { view: true } : {}), ...(rows !== undefined ? { rows } : {}), columns, ...(keys.length ? { foreign_keys: keys } : {}), ...(indexes.length ? { indexes } : {}) };
  });
}

/// Tables and their columns, to compare before and after a change.
function sqliteShape(db: Database): Map<string, string[]> {
  const shape = new Map<string, string[]>();
  for (const one of db.query("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[])
    shape.set(one.name, (db.query(`PRAGMA table_info("${one.name.replace(/"/g, "\"\"")}")`).all() as { name: string; type: string; notnull: number }[]).map((c) => `${c.name} ${c.type || "any"}${c.notnull ? " not null" : ""}`));
  for (const one of db.query("SELECT name, tbl_name FROM sqlite_schema WHERE type='index' AND name NOT LIKE 'sqlite_%'").all() as { name: string; tbl_name: string }[])
    shape.set(`index ${one.name}`, [one.tbl_name]);
  return shape;
}

function sqliteEngine(path: string): Engine {
  const db = new Database(path, { readonly: true });
  db.exec("PRAGMA query_only = 1");
  return {
    async schema(only) { return sqliteSchema(db, only); },
    async query(sql, limit) {
      const statement = db.query(sql);
      const rows: Row[] = [];
      for (const row of statement.iterate() as IterableIterator<Row>) { rows.push(row); if (rows.length > limit) break; }
      statement.finalize();
      return table(rows, limit);
    },
    async explain(sql) {
      const plan = db.query(`EXPLAIN QUERY PLAN ${sql}`).all() as { id: number; parent: number; detail: string }[];
      const depth = new Map<number, number>([[0, -1]]);
      return plan.map((step) => { const d = (depth.get(step.parent) ?? -1) + 1; depth.set(step.id, d); return `${"  ".repeat(d)}${step.detail}`; });
    },
    async try(sql) {
      // A copy, in a folder of its own, thrown away after.
      const folder = mkdtempSync(join(tmpdir(), "demesne-try-"));
      try {
        const copy = join(folder, "copy.db");
        copyFileSync(path, copy);
        for (const suffix of ["-wal", "-shm"]) if (existsSync(path + suffix)) copyFileSync(path + suffix, copy + suffix);
        const scratch = new Database(copy);
        try {
          const before = sqliteShape(scratch), was = scratch.query("SELECT total_changes() AS n").get() as { n: number };
          try { scratch.exec(sql); }
          catch (error) { return { changed: [], rows_touched: 0, failed: error instanceof Error ? error.message : String(error) }; }
          const now = scratch.query("SELECT total_changes() AS n").get() as { n: number };
          return { changed: shapeChanges(before, sqliteShape(scratch)), rows_touched: now.n - was.n };
        } finally { scratch.close(); }
      } finally { rmSync(folder, { recursive: true, force: true }); }
    },
    async close() { db.close(); },
  };
}

/// What changed between two shapes, said plainly: "added table posts (id integer, …)", "users: added column age integer".
export function shapeChanges(before: Map<string, string[]>, after: Map<string, string[]>): string[] {
  const out: string[] = [];
  for (const [name, columns] of after) {
    const old = before.get(name);
    if (name.startsWith("index ")) { if (!old) out.push(`added ${name} on ${columns[0]}`); continue; }
    if (!old) { out.push(`added table ${name} (${columns.join(", ")})`); continue; }
    const added = columns.filter((one) => !old.includes(one)), gone = old.filter((one) => !columns.includes(one));
    const byName = (list: string[]) => new Map(list.map((one) => [one.split(" ")[0]!, one]));
    const addedBy = byName(added), goneBy = byName(gone);
    for (const [column, line] of addedBy) out.push(goneBy.has(column) ? `${name}: changed ${goneBy.get(column)} → ${line}` : `${name}: added column ${line}`);
    for (const [column, line] of goneBy) if (!addedBy.has(column)) out.push(`${name}: dropped column ${line}`);
  }
  for (const name of before.keys()) if (!after.has(name)) out.push(name.startsWith("index ") ? `dropped ${name}` : `dropped table ${name}`);
  return out.length ? out : ["no tables, columns or indexes changed"];
}

// ——— Postgres ———

async function postgresShape(tx: SQL): Promise<Map<string, string[]>> {
  const shape = new Map<string, string[]>();
  const columns = await tx`SELECT table_schema, table_name, column_name, data_type, is_nullable FROM information_schema.columns
    WHERE table_schema NOT IN ('pg_catalog', 'information_schema') ORDER BY table_schema, table_name, ordinal_position` as { table_schema: string; table_name: string; column_name: string; data_type: string; is_nullable: string }[];
  for (const c of columns) {
    const name = c.table_schema === "public" ? c.table_name : `${c.table_schema}.${c.table_name}`;
    shape.set(name, [...shape.get(name) ?? [], `${c.column_name} ${c.data_type}${c.is_nullable === "NO" ? " not null" : ""}`]);
  }
  const indexes = await tx`SELECT schemaname, indexname, tablename FROM pg_indexes WHERE schemaname NOT IN ('pg_catalog', 'information_schema')` as { schemaname: string; indexname: string; tablename: string }[];
  for (const index of indexes) shape.set(`index ${index.indexname}`, [index.tablename]);
  return shape;
}

function postgresEngine(address: string): Engine {
  const sql = new SQL(address, { max: 1, idleTimeout: 10, connectionTimeout: 10 });
  /// Runs work in a transaction that is always rolled back.
  const rolledBack = async <T>(readOnly: boolean, work: (tx: SQL) => Promise<T>): Promise<T> => {
    const reserved = await sql.reserve();
    try {
      await reserved.unsafe(readOnly ? "BEGIN READ ONLY" : "BEGIN");
      try {
        await reserved.unsafe(`SET LOCAL statement_timeout = ${STATEMENT_TIMEOUT_MS}`);
        return await work(reserved as unknown as SQL);
      } finally { await reserved.unsafe("ROLLBACK").catch(() => {}); }
    } finally { reserved.release(); }
  };
  return {
    schema: (only) => rolledBack(true, async (tx) => {
      const tables = await tx`SELECT n.nspname AS schema, c.relname AS name, c.relkind AS kind, c.reltuples::bigint AS estimate, pg_total_relation_size(c.oid) AS bytes
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relkind IN ('r', 'v', 'm', 'p') AND n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg_toast%'
        ORDER BY n.nspname, c.relname` as { schema: string; name: string; kind: string; estimate: string | number; bytes: string | number }[];
      const label = (one: { schema: string; name: string }) => one.schema === "public" ? one.name : `${one.schema}.${one.name}`;
      const pick = only ? tables.filter((one) => label(one).toLowerCase() === only.toLowerCase() || one.name.toLowerCase() === only.toLowerCase()) : tables;
      if (only && !pick.length) throw toolError("NO_TABLE", `no table named ${only}`, `the tables are ${tables.map(label).slice(0, 40).join(", ")}`);
      // A long list of tables comes back as names and sizes; columns for one table, or a few.
      const detailed = pick.length <= 15;
      const out = [];
      for (const one of pick.slice(0, 200)) {
        const base = { table: label(one), ...(one.kind === "v" ? { view: true } : one.kind === "m" ? { materialized_view: true } : {}), rows_estimate: Math.max(0, Number(one.estimate)), size: kb(Number(one.bytes)) };
        if (!detailed) { out.push(base); continue; }
        const columns = await tx`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = ${one.schema} AND table_name = ${one.name} ORDER BY ordinal_position` as { column_name: string; data_type: string; is_nullable: string; column_default: string | null }[];
        const constraints = await tx`SELECT pg_get_constraintdef(con.oid) AS def, con.contype AS type FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = ${one.schema} AND c.relname = ${one.name}` as { def: string; type: string }[];
        const indexes = await tx`SELECT indexdef FROM pg_indexes WHERE schemaname = ${one.schema} AND tablename = ${one.name}` as { indexdef: string }[];
        out.push({ ...base, columns: columns.map((c) => `${c.column_name} ${c.data_type}${c.is_nullable === "NO" ? " not null" : ""}${c.column_default ? ` default ${c.column_default}` : ""}`),
          ...(constraints.length ? { constraints: constraints.map((c) => c.def) } : {}), ...(indexes.length ? { indexes: indexes.map((i) => i.indexdef.replace(/ ON [\w."]+ USING/, " USING")) } : {}) });
      }
      return detailed ? out : { tables: out, note: "ask for one table to see its columns, keys and indexes" };
    }),
    query: (text, limit) => rolledBack(true, async (tx) => table(await tx.unsafe(text) as Row[], limit)),
    explain: (text, analyze) => rolledBack(true, async (tx) => (await tx.unsafe(`EXPLAIN (${analyze ? "ANALYZE, BUFFERS, " : ""}FORMAT TEXT) ${text}`) as { "QUERY PLAN": string }[]).map((row) => row["QUERY PLAN"])),
    try: (text) => rolledBack(false, async (tx) => {
      const before = await postgresShape(tx);
      let touched = 0;
      try {
        // Several statements come back as one result each; one statement as its own result.
        const result = await tx.unsafe(text) as unknown as { count?: number } & unknown[];
        const parts = result.count === undefined && result.every((one) => Array.isArray(one)) ? result as unknown as { count?: number }[] : [result];
        touched = parts.reduce((sum, one) => sum + (Number(one.count) || 0), 0);
      }
      catch (error) { return { changed: [], rows_touched: 0, failed: error instanceof Error ? error.message : String(error) }; }
      return { changed: shapeChanges(before, await postgresShape(tx)), rows_touched: touched };
    }),
    close: () => sql.close(),
  };
}

const kb = (bytes: number) => bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;

export interface DatabaseOptions {
  /// For tests: an engine for a found database instead of a real connection.
  engine?: (found: FoundDatabase) => Engine;
}

const args = (input: unknown): Record<string, unknown> => isRecord(input) ? input : {};

export function databaseTool(options: DatabaseOptions = {}): AgentTool {
  const open = options.engine ?? ((found: FoundDatabase) => found.kind === "sqlite" ? sqliteEngine(found.target) : postgresEngine(found.target));
  return {
    definition: {
      name: DATABASE_TOOL,
      description: "Look inside the project's own database, read-only: what the app has actually stored, not what the code says it should. "
        + "list names the databases the project points at (DATABASE_URL and the like in .env, Prisma or Drizzle config, SQLite files in the folder). "
        + "schema shows tables with their columns, keys, indexes and sizes (table for one). query runs one read-only statement (SELECT, WITH, PRAGMA, SHOW) and returns up to limit rows; it can never write. "
        + "explain shows how the database would run a query (analyze: true runs it to time each step), to find why it is slow and which index would help. "
        + "try runs a migration or a change (CREATE, ALTER, UPDATE…) where it is undone afterwards: on a copy of a SQLite file, or inside a Postgres transaction that is rolled back. It says which tables and columns it would add, drop or change and how many rows it would touch. Nothing is kept; to really change the database, run the project's own migration command. "
        + "database picks one by its name from list when there are several. Supports SQLite and Postgres. Columns named like secrets come back hidden; never ask the person for them.",
      inputSchema: {
        type: "object",
        properties: {
          action: { type: "string", enum: [...DATABASE_ACTIONS] },
          database: { type: "string", maxLength: 300, description: "Which database, by its name from list. Default: the first one." },
          table: { type: "string", maxLength: 200, description: "schema: one table's name" },
          sql: { type: "string", maxLength: 20000, description: "query, explain: one statement. try: the migration, one or several statements." },
          limit: { type: "integer", minimum: 1, maximum: MAX_ROWS, description: `query: most rows to return (default ${DEFAULT_ROWS})` },
          analyze: { type: "boolean", description: "explain: run the query to measure each step (reads only)" },
        },
        required: ["action"],
        additionalProperties: false,
      },
    },
    permission(input) {
      const a = args(input);
      const which = typeof a.database === "string" && a.database.trim() ? a.database.trim().slice(0, 60) : "the project's database";
      if (a.action === "list") return null;
      if (a.action === "try") return { kind: "execute", summary: `Try a change on ${which} and undo it` };
      return { kind: "execute", summary: `Read ${which}` };
    },
    async execute(input, context) {
      const a = args(input);
      const action = DATABASE_ACTIONS.find((one) => one === a.action) as Action | undefined;
      if (!action) throw toolError("INVALID_ACTION", `action must be one of ${DATABASE_ACTIONS.join(", ")}`, "start with action list");
      const root = context.workspaceRoot;
      if (!root) throw toolError("NO_PROJECT", "the database tool reads a project's database", "open the chat in a project");
      const found = findDatabases(root);
      if (action === "list") {
        if (!found.length) return JSON.stringify({ databases: [], hint: "no database found: no DATABASE_URL in .env, no Prisma or Drizzle config with one, no SQLite file in the project. Ask the person where the app keeps its data." });
        return JSON.stringify({ databases: found.map((one) => ({ name: one.name, kind: one.kind, where: one.where, from: one.from, ...(one.kind === "postgres" ? { address: shownAddress(one.target) } : {}) })) });
      }
      const wanted = typeof a.database === "string" ? a.database.trim() : "";
      const db = wanted ? found.find((one) => one.name === wanted) ?? found.find((one) => one.name.toLowerCase() === wanted.toLowerCase()) : found[0];
      if (!db) throw found.length
        ? toolError("NO_DATABASE", `no database named ${wanted}`, `the project's databases are ${found.map((one) => one.name).join(", ")}`)
        : toolError("NO_DATABASE", "this project points at no database", "look for where the app keeps its data, or ask the person");
      const sql = typeof a.sql === "string" ? a.sql.trim() : "";
      if ((action === "query" || action === "explain" || action === "try") && !sql) throw toolError("MISSING_SQL", `${action} needs sql`, "pass the statement in sql");
      const statement = action === "query" || action === "explain" ? oneStatement(sql) : sql;
      if ((action === "query" || action === "explain") && !readOnlyStatement(statement)) throw toolError("READ_ONLY", `${action} only reads (SELECT, WITH, PRAGMA, SHOW)`, "to see what a change would do, use action try");
      if (action === "explain" && a.analyze === true && !/^\s*(select|with|values|table)\b/i.test(statement)) throw toolError("READ_ONLY", "analyze runs the query, so it takes a SELECT", "drop analyze");
      if (action === "try" && !staysInTransaction(statement)) throw toolError("NOT_UNDOABLE", "try runs the change inside a transaction it rolls back, so the change can't COMMIT, BEGIN, VACUUM or ATTACH", "leave those statements out of sql");
      const limit = Math.min(MAX_ROWS, Math.max(1, Number.isInteger(Number(a.limit)) ? Number(a.limit) : DEFAULT_ROWS));
      let engine: Engine;
      try { engine = open(db); }
      catch (error) { throw toolError("CANT_OPEN", `${db.name} could not be opened: ${message(error)}`, "check the file or that the database is running"); }
      const head = { database: db.name, kind: db.kind, where: db.where };
      try {
        if (action === "schema") return JSON.stringify({ ...head, schema: await engine.schema(typeof a.table === "string" && a.table.trim() ? a.table.trim() : undefined) });
        if (action === "query") return JSON.stringify({ ...head, ...await engine.query(statement, limit) });
        if (action === "explain") return JSON.stringify({ ...head, plan: await engine.explain(statement, a.analyze === true) });
        const tried = await engine.try(statement);
        return JSON.stringify({ ...head, tried: db.kind === "sqlite" ? "on a copy, thrown away after" : "in a transaction, rolled back",
          ...(tried.failed ? { failed: tried.failed } : { would_change: tried.changed, rows_touched: tried.rows_touched }), kept: "nothing" });
      } catch (error) {
        if (error instanceof Error && /^\[[A-Z_]+\]/.test(error.message)) throw error;
        throw toolError(failureCode(error), `${db.name}: ${message(error)}`, hintFor(error, db));
      } finally { await engine.close().catch(() => {}); }
    },
  };
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error)).split("\n")[0]!.slice(0, 400);
const failureCode = (error: unknown) => /read[- ]only|readonly|query_only/i.test(message(error)) ? "READ_ONLY" : /connect|ECONNREFUSED|timeout|ENOTFOUND/i.test(message(error)) ? "CANT_CONNECT" : "SQL_ERROR";
function hintFor(error: unknown, db: FoundDatabase): string {
  const text = message(error);
  if (/read[- ]only|readonly|query_only/i.test(text)) return "query only reads; to see what a change would do, use action try";
  if (/ECONNREFUSED|connect/i.test(text)) return db.where === "this computer" ? "the database is not running: start it (the project's dev command or docker compose up), then try again" : `${db.where} could not be reached from this computer`;
  if (/password|authentication/i.test(text)) return "the address in the project's settings was refused; tell the person";
  if (/does not exist|no such (table|column)/i.test(text)) return "check names with action schema";
  return "fix the statement and try again";
}
