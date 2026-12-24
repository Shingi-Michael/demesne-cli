import type { CommandRecord } from "@demesne/protocol";
import { Database } from "bun:sqlite";
import { chmodSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import {
  type FoundryArtifact,
  type FoundryArtifactDetail,
  type FoundryShelfVersion,
  type FoundryShot,
  type FoundryWhy,
  type FoundryStage,
  stageText,
  cleanWalk,
  stageFromText,
  type FoundryKind,
  FOUNDRY_KINDS,
  FOUNDRY_MAX_DATA_BYTES,
  FOUNDRY_FILE_NAME,
  FOUNDRY_MAX_SOURCE_BYTES,
  type ImageArtifact,
  type TurnAttachment,
  type ArtifactPage,
  PROTOCOL_VERSION,
  type ContextPlan,
  type PrefixReport,
  type SessionCheckpoint,
  type EventEnvelope,
  type EventType,
  type ModelMessage,
  type PermissionDecision,
  type UserAnswer,
  type UserQuestion,
  type QuestionState,
  type QuestionMode,
  type QuestionActionRequest,
  type PermissionMode,
  type PendingPermissionSnapshot,
  type ProviderCallSnapshot,
  type ProviderMetrics,
  type Session,
  type SessionExportTurn,
  type StoredModelMessage,
  type TokenUsage,
  type Turn,
  type TurnStatus,
  type ToolFileChange,
  type SessionRewindState,
  type TurnVersions,
  derivePersistedRule,
  openedPullRequest,
  type MessageHit,
} from "@demesne/protocol";
import { QuestionRepository } from "./questions.ts";
export { QuestionStateError } from "./questions.ts";

/// One file a rewind put back: its text before the rewound edits and after
/// them, so Redo can return it. null text means the file didn't exist.
export interface RewindFile {
  path: string;
  before: string | null;
  after: string | null;
}

/// A rewind hides the events and model messages after its cut, up to where
/// the session stood when it ran; Redo brings them back.
export interface SessionRewind {
  id: string;
  sessionId: string;
  turnId: string;
  toolCallId: string | null;
  cutEventId: number;
  untilEventId: number;
  cutMessageId: number;
  untilMessageId: number;
  files: RewindFile[];
  commands: number;
  createdAt: string;
  redoneAt: string | null;
}

/// Where a rewind cuts: after the batch of tool calls a step belongs to, or
/// before a message.
export interface RewindCut {
  turnId: string;
  toolCallId: string | null;
  cutEventId: number;
  cutMessageId: number;
}

export interface SnapshotFile {
  path: string;
  existed: boolean;
  data: Uint8Array | null;
  postExisted?: boolean | null;
  postHash?: string | null;
  revertedAt?: string;
}

interface SnapshotRow {
  turn_id: string;
  file_path: string;
  kind: "file" | "absent";
  content: Uint8Array | null;
  post_kind: "file" | "absent" | null;
  post_hash: string | null;
  reverted_at: string | null;
}

interface SessionRow {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  workspace_id: string | null;
  workspace_root: string | null;
  context_start_message_id: number | null;
  archived_at: string | null;
  pinned_at: string | null;
  back_at: string | null;
  pr_url: string | null;
  preferred_model: string | null;
  preferred_reasoning: string | null;
  auto_approve: number;
  accept_edits: number;
  orchestrate: number;
}

interface TurnRow {
  id: string;
  session_id: string;
  content: string;
  response_text: string;
  status: TurnStatus;
  created_at: string;
  completed_at: string | null;
  permission_mode: PermissionMode;
  thinking_enabled: number | null;
  plan_only: number | null;
  kind: string;
  attachments_json: string | null;
  from_drive: number | null;
  from_routine: string | null;
}

interface EventRow {
  id: number;
  type: EventType;
  occurred_at: string;
  workspace_id: string | null;
  session_id: string;
  turn_id: string | null;
  agent_run_id: string | null;
  payload: string;
}

interface ProviderCallRow {
  id: string;
  turn_id: string;
  provider: string;
  model: string;
  status: "running" | "completed" | "cancelled" | "interrupted" | "failed";
  input_tokens: number | null;
  output_tokens: number | null;
  total_tokens: number | null;
  cached_input_tokens: number | null;
  cache_write_tokens: number | null;
  prefix_json: string | null;
  queue_duration_ms: number | null;
  duration_ms: number | null;
  time_to_first_token_ms: number | null;
  context_plan_json: string | null;
  finish_reason: string | null;
}

interface ModelMessageRow {
  notes_json: string | null;
  responses_json: string | null;
  image_artifact_ids_json: string | null;
  id: number;
  turn_id: string;
  role: "user" | "assistant" | "tool";
  content: string | null;
  tool_call_id: string | null;
  tool_calls_json: string | null;
}

interface ToolCallRow {
  id: string;
  turn_id: string;
  provider_call_id: string;
  provider_tool_call_id: string;
  name: string;
  arguments_json: string;
  status: string;
  permission_id: string | null;
  permission_status: string;
  result_text: string | null;
  error_message: string | null;
}

interface FoundryRow { id: string; title: string; kind: FoundryKind; workspace: string | null; session_id: string | null; created_at: string; updated_at: string; version: number;
  description: string | null; based_on: string | null; based_on_version: number | null; built?: number }
/// A version's why, kept as JSON text; '' when it has none.
const whyText = (why: FoundryWhy | null | undefined) => {
  const direction = why?.direction?.trim().slice(0, 300) ?? "", look = why?.look?.trim().slice(0, 300) ?? "", dropped = why?.dropped?.trim().slice(0, 300) ?? "";
  const from = why?.from?.trim().slice(0, 300) ?? "", followed = why?.followed?.trim().slice(0, 300) ?? "";
  const walk = cleanWalk(why?.walk);
  const onLook = why?.onLook?.trim().slice(0, 300) ?? "";
  return direction || look || dropped || from || walk || onLook ? JSON.stringify({ direction, look, dropped, ...(from ? { from } : {}), ...(followed ? { followed } : {}), ...(onLook ? { onLook } : {}), ...(walk ? { walk } : {}) }) : "";
};
const walkOf = (value: unknown) => { const walk = cleanWalk(value); return walk ? { walk } : {}; };
const parseWhy = (text: string | null | undefined): FoundryWhy | null => {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as Partial<FoundryWhy>;
    return { direction: String(value.direction ?? ""), look: String(value.look ?? ""), dropped: String(value.dropped ?? ""), ...(value.from ? { from: String(value.from) } : {}), ...(value.followed ? { followed: String(value.followed) } : {}), ...(value.onLook ? { onLook: String(value.onLook).slice(0, 300) } : {}), ...walkOf(value.walk) };
  } catch { return null; }
};

/// Pixels per point: what the picture says (a window capture, the browser), else a guess
/// from its size (a picture wider than any 1x screen came from a Retina one).
/// Step 6: a page's other files as kept: JSON {name: text}, or "" for none.
function filesText(files: Record<string, string> | null): string {
  const kept = Object.entries(files ?? {}).filter(([name, text]) => FOUNDRY_FILE_NAME.test(name) && typeof text === "string");
  return kept.length ? JSON.stringify(Object.fromEntries(kept)) : "";
}
function filesFrom(text: string | null | undefined): Record<string, string> | undefined {
  if (!text) return undefined;
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    const kept = Object.entries(parsed ?? {}).filter((entry): entry is [string, string] => FOUNDRY_FILE_NAME.test(entry[0]) && typeof entry[1] === "string");
    return kept.length ? Object.fromEntries(kept) : undefined;
  } catch { return undefined; }
}
const foundryShot = (image: ImageArtifact): FoundryShot => {
  const told = image.viewport?.deviceScaleFactor ?? (image.viewport?.width ? image.width / image.viewport.width : 0);
  return { id: image.id, width: image.width, height: image.height, mimeType: image.mimeType,
    scale: told > 0 && told <= 8 ? Math.round(told * 100) / 100 : image.width >= 2400 ? 2 : 1 };
};
const foundryArtifact = (row: FoundryRow): FoundryArtifact => ({ id: row.id, title: row.title, kind: row.kind, workspace: row.workspace,
  sessionId: row.session_id, createdAt: row.created_at, updatedAt: row.updated_at, version: row.version, description: row.description ?? "",
  basedOn: row.based_on && row.based_on_version ? { id: row.based_on, version: row.based_on_version } : null, ...(row.built ? { built: true as const } : {}) });

/// The words around the first match, marked as FTS5's snippet() marks them.
function around(content: string, word: string): string {
  const at = content.toLowerCase().indexOf(word.toLowerCase());
  if (at < 0) return content.slice(0, 140);
  const from = Math.max(0, at - 60), to = Math.min(content.length, at + word.length + 80);
  return `${from ? "…" : ""}${content.slice(from, at)}\u0002${content.slice(at, at + word.length)}\u0003${content.slice(at + word.length, to)}${to < content.length ? "…" : ""}`;
}

export class NotFoundError extends Error {}
export class InvalidStateError extends Error {}

export type EventSink = (event: EventEnvelope) => void;
const STORAGE_SCHEMA_VERSION = 8;

export class DemesneStore {
  readonly filename: string;
  readonly database: Database;
  readonly userQuestions: QuestionRepository;
  private eventSink: EventSink | undefined;
  private ftsEnabled = false;

  constructor(filename: string, eventSink?: EventSink) {
    this.filename = filename;
    if (filename !== ":memory:") {
      mkdirSync(dirname(filename), { recursive: true, mode: 0o700 });
    }
    this.database = new Database(filename, { create: true, strict: true });
    const schemaVersion = (this.database.query("PRAGMA user_version").get() as { user_version: number }).user_version;
    if (schemaVersion > STORAGE_SCHEMA_VERSION) {
      this.database.close();
      throw new Error(`Database schema ${schemaVersion} is newer than supported schema ${STORAGE_SCHEMA_VERSION}`);
    }
    this.eventSink = eventSink;
    this.database.run("PRAGMA journal_mode = WAL");
    this.database.run("PRAGMA foreign_keys = ON");
    // SQLite's default, stated explicitly: some builds (macOS's system SQLite)
    // enable legacy renames, which would hide platform differences in migrations.
    this.database.run("PRAGMA legacy_alter_table = OFF");
    if (filename !== ":memory:") {
      for (const path of [filename, `${filename}-wal`, `${filename}-shm`]) {
        if (existsSync(path)) chmodSync(path, 0o600);
      }
    }
    this.migrate();
    this.userQuestions = new QuestionRepository(this.database,schemaVersion < 8);
    this.database.run(`      CREATE TABLE IF NOT EXISTS command_runs (
        id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        turn_id TEXT NOT NULL REFERENCES turns(id), created_at TEXT NOT NULL, data_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS command_runs_session ON command_runs(session_id, created_at);

    `);
    this.database.run(`CREATE TABLE IF NOT EXISTS image_artifacts (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      session_id TEXT NOT NULL REFERENCES sessions(id),
      turn_id TEXT NOT NULL REFERENCES turns(id),
      source_key TEXT NOT NULL UNIQUE,
      descriptor TEXT NOT NULL
    ); CREATE INDEX IF NOT EXISTS image_artifacts_session ON image_artifacts(session_id, sequence);`);
    this.database.run(`CREATE TABLE IF NOT EXISTS foundry_artifacts (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, kind TEXT NOT NULL, workspace TEXT,
      session_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL
    ); CREATE INDEX IF NOT EXISTS foundry_artifacts_updated ON foundry_artifacts(updated_at);
    CREATE TABLE IF NOT EXISTS foundry_versions (
      artifact_id TEXT NOT NULL REFERENCES foundry_artifacts(id) ON DELETE CASCADE, version INTEGER NOT NULL,
      created_at TEXT NOT NULL, session_id TEXT, turn_id TEXT, note TEXT NOT NULL, source TEXT NOT NULL,
      PRIMARY KEY (artifact_id, version)
    );
    CREATE TABLE IF NOT EXISTS foundry_data (
      artifact_id TEXT PRIMARY KEY REFERENCES foundry_artifacts(id) ON DELETE CASCADE, data TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS foundry_notes (
      artifact_id TEXT PRIMARY KEY REFERENCES foundry_artifacts(id) ON DELETE CASCADE, version INTEGER NOT NULL, notes TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS foundry_shots (
      artifact_id TEXT NOT NULL REFERENCES foundry_artifacts(id) ON DELETE CASCADE, shot_id TEXT NOT NULL, descriptor TEXT NOT NULL,
      PRIMARY KEY (artifact_id, shot_id)
    );`);
    // Pass 208 A: a description per mockup, what it was made from, and the
    // version one ask would use when it made several.
    if (!this.hasColumn("foundry_artifacts", "description")) this.database.run("ALTER TABLE foundry_artifacts ADD COLUMN description TEXT NOT NULL DEFAULT ''");
    if (!this.hasColumn("foundry_artifacts", "based_on")) this.database.run("ALTER TABLE foundry_artifacts ADD COLUMN based_on TEXT");
    if (!this.hasColumn("foundry_artifacts", "based_on_version")) this.database.run("ALTER TABLE foundry_artifacts ADD COLUMN based_on_version INTEGER");
    if (!this.hasColumn("foundry_versions", "recommended")) this.database.run("ALTER TABLE foundry_versions ADD COLUMN recommended INTEGER NOT NULL DEFAULT 0");
    // Pass 218 A: why each version looks the way it does, as JSON.
    if (!this.hasColumn("foundry_versions", "why")) this.database.run("ALTER TABLE foundry_versions ADD COLUMN why TEXT NOT NULL DEFAULT ''");
    // Pass 219 A: the ask that made each version, kept with it so it outlives the chat.
    if (!this.hasColumn("foundry_versions", "ask")) this.database.run("ALTER TABLE foundry_versions ADD COLUMN ask TEXT NOT NULL DEFAULT ''");
    // Pass 221 A: where each version sits and how its demo goes, as JSON.
    if (!this.hasColumn("foundry_versions", "stage")) this.database.run("ALTER TABLE foundry_versions ADD COLUMN stage TEXT NOT NULL DEFAULT ''");
    // Pass 241 A: a build's record, kept beside the mockup it was built from.
    if (!this.hasColumn("foundry_artifacts", "built")) this.database.run("ALTER TABLE foundry_artifacts ADD COLUMN built INTEGER NOT NULL DEFAULT 0");
    // Step 6: a page's other files, as JSON {name: text}, with each version.
    if (!this.hasColumn("foundry_versions", "files")) this.database.run("ALTER TABLE foundry_versions ADD COLUMN files TEXT NOT NULL DEFAULT ''");
    if (schemaVersion < STORAGE_SCHEMA_VERSION) this.database.run(`PRAGMA user_version = ${STORAGE_SCHEMA_VERSION}`);
    this.recoverInterruptedTurns();
    this.userQuestions.recover();
  }

  setEventSink(eventSink: EventSink): void {
    this.eventSink = eventSink;
  }

  recordImageArtifact(artifact: ImageArtifact, sourceKey: string): ImageArtifact {
    const result = this.database.transaction(() => {
      const existing = this.database.query("SELECT descriptor FROM image_artifacts WHERE source_key = ?").get(sourceKey) as { descriptor: string } | null;
      if (existing) {
        const saved = JSON.parse(existing.descriptor) as ImageArtifact;
        if (saved.sessionId !== artifact.sessionId || saved.turnId !== artifact.turnId) throw new InvalidStateError("Artifact source identity mismatch");
        return { artifact: saved, event: null };
      }
      if (this.getTurnOrThrow(artifact.turnId).sessionId !== artifact.sessionId) throw new InvalidStateError("Artifact session mismatch");
      this.database.query("INSERT INTO image_artifacts(id,session_id,turn_id,source_key,descriptor) VALUES (?,?,?,?,?)")
        .run(artifact.id, artifact.sessionId, artifact.turnId, sourceKey, JSON.stringify(artifact));
      const event = this.insertEvent("artifact.created", artifact.sessionId, artifact.turnId, { artifact }, artifact.createdAt);
      return { artifact, event };
    })();
    if (result.event) this.eventSink?.(result.event);
    return result.artifact;
  }

  getImageArtifact(sessionId: string, id: string): ImageArtifact | null {
    const row = this.database.query("SELECT descriptor FROM image_artifacts WHERE session_id = ? AND id = ?").get(sessionId, id) as { descriptor: string } | null;
    return row ? JSON.parse(row.descriptor) : null;
  }

  listImageArtifacts(sessionId: string, after = 0, limit = 50): ArtifactPage {
    this.getSessionOrThrow(sessionId);
    return this.database.transaction(() => {
      const rows = this.database.query("SELECT sequence, descriptor FROM image_artifacts WHERE session_id = ? AND sequence > ? ORDER BY sequence LIMIT ?")
        .all(sessionId, after, Math.min(100, Math.max(1, limit)) + 1) as { sequence: number; descriptor: string }[];
      const more = rows.length > Math.min(100, Math.max(1, limit));
      if (more) rows.pop();
      const watermark = (this.database.query("SELECT COALESCE(MAX(id),0) AS id FROM events WHERE session_id = ?").get(sessionId) as { id: number }).id;
      return { artifacts: rows.map((row) => JSON.parse(row.descriptor) as ImageArtifact), nextCursor: more ? rows.at(-1)!.sequence : null, watermark };
    })();
  }

  /// Foundry: saves a new artifact, or a new version of one, in one step.
  /// `baseVersion` is the version the writer last read: when the artifact has
  /// moved past it (someone else saved, or Edit source was used) the save is
  /// refused instead of silently clobbering that work, as an artifact publish is.
  saveFoundryArtifact(input: { id?: string; title?: string; kind?: FoundryKind; workspace?: string | null; sessionId?: string | null; turnId?: string | null; note?: string;
    description?: string; basedOn?: { id: string; version: number } | null; recommended?: boolean; why?: FoundryWhy | null; stage?: FoundryStage | null; source: string; baseVersion?: number;
    /// A build's record (pass 241 A): set when it is made; a later build moves basedOn to the version it followed.
    built?: boolean;
    /// Step 6: the page's other files; not given, a new version keeps the ones before; null or {} has none.
    files?: Record<string, string> | null }): FoundryArtifactDetail {
    const given = input.files === undefined ? undefined : filesText(input.files);
    if (Buffer.byteLength(input.source) + Buffer.byteLength(given ?? "") > FOUNDRY_MAX_SOURCE_BYTES) throw new InvalidStateError("Foundry source is larger than 512 KB");
    const now = new Date().toISOString();
    const why = whyText(input.why);
    const ask = this.askOf(input.turnId);
    const description = input.description?.trim() || null;
    const id = this.database.transaction(() => {
      if (input.id) {
        const row = this.database.query("SELECT version FROM foundry_artifacts WHERE id = ?").get(input.id) as { version: number } | null;
        if (!row) throw new NotFoundError("Foundry artifact not found");
        if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new InvalidStateError(`Foundry artifact is at version ${row.version}, not ${input.baseVersion}`);
        // One ask, one version (pass 197 A): a save in the turn that made the
        // latest version (the agent fixing its own page after a look or a
        // try) changes that version instead of adding another.
        const last = this.database.query("SELECT turn_id, recommended FROM foundry_versions WHERE artifact_id = ? AND version = ?").get(input.id, row.version) as { turn_id: string | null; recommended: number } | null;
        // A surface or a demo not given is kept from the version before (pass 221 A).
        const stage = this.stageWith(input.id, row.version, input.stage);
        if (input.turnId && last?.turn_id === input.turnId) {
          this.database.query("UPDATE foundry_artifacts SET updated_at = ?, title = COALESCE(?, title), description = COALESCE(?, description) WHERE id = ?").run(now, input.title?.trim() || null, description, input.id);
          this.database.query("UPDATE foundry_versions SET source = ?, created_at = ?, note = CASE WHEN note = '' THEN ? ELSE note END, recommended = ?, why = CASE WHEN ? = '' THEN why ELSE ? END, stage = ?, files = COALESCE(?, files) WHERE artifact_id = ? AND version = ?")
            .run(input.source, now, input.note?.trim() ?? "", input.recommended === undefined ? last.recommended : input.recommended ? 1 : 0, why, why, stage, given ?? null, input.id, row.version);
          if (input.recommended) this.onlyRecommended(input.id, row.version, input.turnId);
          if (input.built && input.basedOn) this.database.query("UPDATE foundry_artifacts SET based_on = ?, based_on_version = ? WHERE id = ? AND built = 1").run(input.basedOn.id, input.basedOn.version, input.id);
          return input.id;
        }
        const version = row.version + 1;
        this.database.query("UPDATE foundry_artifacts SET version = ?, updated_at = ?, title = COALESCE(?, title), description = COALESCE(?, description) WHERE id = ?").run(version, now, input.title?.trim() || null, description, input.id);
        if (input.built && input.basedOn) this.database.query("UPDATE foundry_artifacts SET based_on = ?, based_on_version = ? WHERE id = ? AND built = 1").run(input.basedOn.id, input.basedOn.version, input.id);
        const files = given ?? (this.database.query("SELECT files FROM foundry_versions WHERE artifact_id = ? AND version = ?").get(input.id, row.version) as { files: string } | null)?.files ?? "";
        this.database.query("INSERT INTO foundry_versions(artifact_id,version,created_at,session_id,turn_id,note,source,recommended,why,ask,stage,files) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")
          .run(input.id, version, now, input.sessionId ?? null, input.turnId ?? null, input.note ?? "", input.source, input.recommended ? 1 : 0, why, ask, stage, files);
        if (input.recommended && input.turnId) this.onlyRecommended(input.id, version, input.turnId);
        return input.id;
      }
      if (!input.kind || !FOUNDRY_KINDS.includes(input.kind)) throw new InvalidStateError(`Foundry kind must be one of ${FOUNDRY_KINDS.join(", ")}`);
      const title = input.title?.trim();
      if (!title) throw new InvalidStateError("A Foundry artifact needs a title");
      const created = crypto.randomUUID();
      this.database.query("INSERT INTO foundry_artifacts(id,title,kind,workspace,session_id,created_at,updated_at,version,description,based_on,based_on_version,built) VALUES (?,?,?,?,?,?,?,1,?,?,?,?)")
        .run(created, title.slice(0, 200), input.kind, input.workspace ?? null, input.sessionId ?? null, now, now, (description ?? "").slice(0, 600), input.basedOn?.id ?? null, input.basedOn?.version ?? null, input.built ? 1 : 0);
      this.database.query("INSERT INTO foundry_versions(artifact_id,version,created_at,session_id,turn_id,note,source,recommended,why,ask,stage,files) VALUES (?,1,?,?,?,?,?,?,?,?,?,?)")
        .run(created, now, input.sessionId ?? null, input.turnId ?? null, input.note ?? "", input.source, input.recommended ? 1 : 0, why, ask, stageText(input.stage), given ?? "");
      if (input.recommended && input.turnId) this.onlyRecommended(created, 1, input.turnId);
      return created;
    })();
    return this.getFoundryArtifact(id)!;
  }

  /// Step 7: a new mockup that starts from one version of another: the same
  /// kind, page, files, pictures, surface and demo, named "<title> 2" (or the
  /// next free number), based on that version, in the same project. Its
  /// history starts here; the one it came from is left as it was.
  copyFoundryArtifact(id: string, version?: number): FoundryArtifactDetail {
    const from = this.getFoundryArtifact(id, version);
    if (!from) throw new NotFoundError("Foundry artifact not found");
    if (from.built) throw new InvalidStateError("A build's record can't start a new mockup");
    const stem = from.title.replace(/\s+\d+$/, "").slice(0, 190) || "Mockup";
    const taken = new Set((this.database.query("SELECT title FROM foundry_artifacts").all() as { title: string }[]).map((row) => row.title));
    let n = 2;
    while (taken.has(`${stem} ${n}`) && n < 1000) n++;
    const stage = this.database.query("SELECT stage FROM foundry_versions WHERE artifact_id = ? AND version = ?").get(id, from.version) as { stage: string } | null;
    const made = this.saveFoundryArtifact({ kind: from.kind, title: `${stem} ${n}`, workspace: from.workspace, source: from.source, files: from.files ?? null,
      note: `Started from ${from.title} v${from.version}`.slice(0, 300), description: from.description, basedOn: { id: from.id, version: from.version }, stage: stageFromText(stage?.stage) });
    for (const shot of this.listFoundryShots(id)) this.keepFoundryShot(made.id, shot);
    return this.getFoundryArtifact(made.id)!;
  }

  /// A version's stage with what a save changed: a surface or a demo not given stays as it was.
  private stageWith(id: string, version: number, stage: FoundryStage | null | undefined): string {
    const row = this.database.query("SELECT stage FROM foundry_versions WHERE artifact_id = ? AND version = ?").get(id, version) as { stage: string } | null;
    const before = stageFromText(row?.stage);
    return stageText({ ...before, ...(stage?.surface ? { surface: stage.surface } : {}), ...(stage?.demo ? { demo: stage.demo } : {}) });
  }

  /// The person's message for a turn, on one line and cut, for the version it made.
  private askOf(turnId: string | null | undefined): string {
    if (!turnId) return "";
    const row = this.database.query("SELECT content FROM turns WHERE id = ?").get(turnId) as { content: string } | null;
    // What the app folded under the message (pasted text, the marked parts of a mockup) is not what the person said.
    const said = row?.content.replace(/(^|\n)`{3,}(?:paste|parts)\n[\s\S]*$/, "") ?? "";
    const text = (said.trim() ? said : row?.content ?? "").replace(/\s+/g, " ").trim();
    return text.length > 600 ? `${text.slice(0, 599).trimEnd()}…` : text;
  }

  /// One ask recommends one mockup: marking one unmarks the others it made.
  private onlyRecommended(id: string, version: number, turnId: string) {
    this.database.query("UPDATE foundry_versions SET recommended = 0 WHERE turn_id = ? AND NOT (artifact_id = ? AND version = ?)").run(turnId, id, version);
  }

  /// Names and words without a new version (pass 208 A): renaming a mockup,
  /// naming or recommending its latest version, describing it.
  describeFoundryArtifact(id: string, input: { title?: string; description?: string; note?: string; recommended?: boolean; why?: FoundryWhy | null; stage?: FoundryStage | null }): FoundryArtifactDetail {
    this.database.transaction(() => {
      const row = this.database.query("SELECT version FROM foundry_artifacts WHERE id = ?").get(id) as { version: number } | null;
      if (!row) throw new NotFoundError("Foundry artifact not found");
      const title = input.title?.trim().slice(0, 200) || null, description = input.description?.trim().slice(0, 600) || null;
      this.database.query("UPDATE foundry_artifacts SET title = COALESCE(?, title), description = COALESCE(?, description) WHERE id = ?").run(title, description, id);
      if (input.note?.trim()) this.database.query("UPDATE foundry_versions SET note = ? WHERE artifact_id = ? AND version = ?").run(input.note.trim().slice(0, 300), id, row.version);
      const why = whyText(input.why);
      if (why) this.database.query("UPDATE foundry_versions SET why = ? WHERE artifact_id = ? AND version = ?").run(why, id, row.version);
      if (input.stage) this.database.query("UPDATE foundry_versions SET stage = ? WHERE artifact_id = ? AND version = ?").run(this.stageWith(id, row.version, input.stage), id, row.version);
      if (input.recommended !== undefined) {
        this.database.query("UPDATE foundry_versions SET recommended = ? WHERE artifact_id = ? AND version = ?").run(input.recommended ? 1 : 0, id, row.version);
        const turn = this.database.query("SELECT turn_id FROM foundry_versions WHERE artifact_id = ? AND version = ?").get(id, row.version) as { turn_id: string | null } | null;
        if (input.recommended && turn?.turn_id) this.onlyRecommended(id, row.version, turn.turn_id);
      }
    })();
    return this.getFoundryArtifact(id)!;
  }

  /// The record of the builds of a mockup (pass 241 A), if one was made.
  foundryBuiltFor(id: string): string | null {
    const row = this.database.query("SELECT id FROM foundry_artifacts WHERE built = 1 AND based_on = ? ORDER BY updated_at DESC LIMIT 1").get(id) as { id: string } | null;
    return row?.id ?? null;
  }

  /// What the person said they like on a mockup (pass 242 A): the keep notes
  /// pinned on it, oldest first, the newest eight. A keep is a line of the
  /// notes message that starts with a heart ("♥ · Most chosen tag: keep it").
  foundryLikes(id: string): string[] {
    if (!/^[\w-]+$/.test(id)) return [];
    const rows = this.database.query("SELECT content FROM turns WHERE content LIKE ? ESCAPE '\\' ORDER BY created_at, rowid")
      .all(`%(id ${id.replace(/[\\%_]/g, (char) => `\\${char}`)}, v%`) as { content: string }[];
    const liked: string[] = [];
    for (const row of rows) {
      const said = row.content.replace(/(^|\n)`{3,}parts\n[\s\S]*$/, "");
      for (const line of said.split("\n")) {
        const keep = /^♥ · (.+)$/.exec(line.trim())?.[1]?.replace(/\s+/g, " ").trim().slice(0, 240);
        if (!keep) continue;
        const at = liked.indexOf(keep);
        if (at >= 0) liked.splice(at, 1);
        liked.push(keep);
      }
    }
    return liked.slice(-8);
  }

  /// What one ask made: each mockup it saved and whether it is the pick.
  foundryInTurn(turnId: string): { id: string; title: string; version: number; recommended: boolean }[] {
    const rows = this.database.query("SELECT v.artifact_id AS id, a.title AS title, v.version AS version, v.recommended AS recommended FROM foundry_versions v JOIN foundry_artifacts a ON a.id = v.artifact_id WHERE v.turn_id = ? ORDER BY v.rowid")
      .all(turnId) as { id: string; title: string; version: number; recommended: number }[];
    return rows.map((row) => ({ ...row, recommended: row.recommended === 1 }));
  }

  listFoundryArtifacts(): FoundryArtifact[] {
    const rows = this.database.query("SELECT * FROM foundry_artifacts ORDER BY updated_at DESC LIMIT 500").all() as FoundryRow[];
    return rows.map(foundryArtifact);
  }

  /// Pass 273 A: each mockup's newest source, for searching the words on the page.
  foundryNewestSources(): { id: string; kind: string; source: string }[] {
    return this.database.query("SELECT a.id AS id, a.kind AS kind, v.source AS source FROM foundry_artifacts a JOIN foundry_versions v ON v.artifact_id = a.id AND v.version = a.version ORDER BY a.updated_at DESC LIMIT 500")
      .all() as { id: string; kind: string; source: string }[];
  }

  /// Every version of every artifact, newest first, for Foundry's long page.
  listFoundryVersions(limit = 400): FoundryShelfVersion[] {
    const rows = this.database.query("SELECT artifact_id, version, created_at, session_id, turn_id, note, recommended, why, ask, stage FROM foundry_versions ORDER BY created_at DESC, version DESC LIMIT ?")
      .all(limit) as { artifact_id: string; version: number; created_at: string; session_id: string | null; turn_id: string | null; note: string; recommended: number; why: string; ask: string; stage: string }[];
    return rows.map((row) => ({ artifactId: row.artifact_id, version: row.version, createdAt: row.created_at, sessionId: row.session_id, turnId: row.turn_id, note: row.note, recommended: row.recommended === 1, why: parseWhy(row.why), ...(row.ask ? { ask: row.ask } : {}), stage: stageFromText(row.stage) }));
  }

  getFoundryArtifact(id: string, version?: number): FoundryArtifactDetail | null {
    const row = this.database.query("SELECT * FROM foundry_artifacts WHERE id = ?").get(id) as FoundryRow | null;
    if (!row) return null;
    const versions = this.database.query("SELECT version, created_at, session_id, turn_id, note, recommended, why, ask, stage, length(CAST(source AS BLOB)) + length(CAST(files AS BLOB)) AS bytes FROM foundry_versions WHERE artifact_id = ? ORDER BY version DESC")
      .all(id) as { version: number; created_at: string; session_id: string | null; turn_id: string | null; note: string; recommended: number; why: string; ask: string; stage: string; bytes: number }[];
    const pick = version ?? row.version;
    const source = this.database.query("SELECT source, files FROM foundry_versions WHERE artifact_id = ? AND version = ?").get(id, pick) as { source: string; files: string } | null;
    if (!source) return null;
    const shots = this.listFoundryShots(id).map(foundryShot), files = filesFrom(source.files);
    return { ...foundryArtifact(row), version: pick, source: source.source, ...(shots.length ? { shots } : {}), ...(files ? { files } : {}),
      versions: versions.map((item) => ({ version: item.version, createdAt: item.created_at, sessionId: item.session_id, turnId: item.turn_id, note: item.note, recommended: item.recommended === 1, why: parseWhy(item.why), ...(item.ask ? { ask: item.ask } : {}), stage: stageFromText(item.stage), byteLength: item.bytes })) };
  }

  renameFoundryArtifact(id: string, title: string): FoundryArtifact {
    const clean = title.trim().slice(0, 200);
    if (!clean) throw new InvalidStateError("Enter a title");
    if (!this.database.query("UPDATE foundry_artifacts SET title = ? WHERE id = ?").run(clean, id).changes) throw new NotFoundError("Foundry artifact not found");
    return foundryArtifact(this.database.query("SELECT * FROM foundry_artifacts WHERE id = ?").get(id) as FoundryRow);
  }

  /// What a page saved (demesne.save): one JSON object per artifact, kept
  /// across versions, gone with the artifact.
  getFoundryData(id: string): Record<string, unknown> {
    if (!this.database.query("SELECT 1 FROM foundry_artifacts WHERE id = ?").get(id)) throw new NotFoundError("Foundry artifact not found");
    const row = this.database.query("SELECT data FROM foundry_data WHERE artifact_id = ?").get(id) as { data: string } | null;
    try { const data = row ? JSON.parse(row.data) : {}; return data && typeof data === "object" && !Array.isArray(data) ? data : {}; } catch { return {}; }
  }

  /// Keeps one named value (null forgets it); the whole page keeps up to 256 KB.
  setFoundryData(id: string, name: string, value: unknown): Record<string, unknown> {
    if (!name || name.length > 200) throw new InvalidStateError("A saved value needs a name of up to 200 characters");
    return this.database.transaction(() => {
      const data = this.getFoundryData(id);
      if (value === null || value === undefined) delete data[name]; else data[name] = value;
      const text = JSON.stringify(data);
      if (Buffer.byteLength(text) > FOUNDRY_MAX_DATA_BYTES) throw new InvalidStateError("That is too much to save; a page keeps up to 256 KB");
      this.database.query("INSERT INTO foundry_data(artifact_id,data,updated_at) VALUES (?,?,?) ON CONFLICT(artifact_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at")
        .run(id, text, new Date().toISOString());
      return data;
    })();
  }

  /// Notes pinned on a mockup on Foundry and not sent yet: kept here so a
  /// restart does not lose them, the model can read them (foundry_read), and
  /// the next message carries them. One list per mockup, on the version they
  /// were pinned on; an empty list forgets them. Up to 8 MB with the pictures around their pins.
  waitingFoundryNotes(id?: string): { id: string; version: number; notes: Record<string, unknown>[] }[] {
    const rows = (id ? this.database.query("SELECT artifact_id, version, notes FROM foundry_notes WHERE artifact_id = ?").all(id) : this.database.query("SELECT artifact_id, version, notes FROM foundry_notes ORDER BY updated_at").all()) as { artifact_id: string; version: number; notes: string }[];
    return rows.flatMap((row) => { try { const notes = JSON.parse(row.notes); return Array.isArray(notes) && notes.length ? [{ id: row.artifact_id, version: row.version, notes }] : []; } catch { return []; } });
  }
  setWaitingFoundryNotes(id: string, version: number, notes: Record<string, unknown>[]): void {
    if (!this.database.query("SELECT 1 FROM foundry_artifacts WHERE id = ?").get(id)) throw new NotFoundError("Foundry artifact not found");
    if (!notes.length) { this.database.query("DELETE FROM foundry_notes WHERE artifact_id = ?").run(id); return; }
    const text = JSON.stringify(notes.slice(0, 40));
    if (Buffer.byteLength(text) > 8 * 1024 * 1024) throw new InvalidStateError("Those notes are too big to keep");
    this.database.query("INSERT INTO foundry_notes(artifact_id,version,notes,updated_at) VALUES (?,?,?,?) ON CONFLICT(artifact_id) DO UPDATE SET version = excluded.version, notes = excluded.notes, updated_at = excluded.updated_at")
      .run(id, Math.max(1, Math.floor(version)), text, new Date().toISOString());
  }

  /// Pass 240 A: a picture a mockup shows, kept with the mockup so it outlives
  /// the chat it was taken in (the bytes stay in the artifact folder, by hash).
  /// Changes the person asked for on OTHER mockups of the same project, newest first
  /// (pass 245 A): the numbered lines of the notes they sent from Foundry. A change asked
  /// for again on another mockup is their taste, so the model is shown these beside the new notes.
  foundryChangesElsewhere(id: string, limit = 10): { on: string; note: string }[] {
    const home = this.database.query("SELECT workspace FROM foundry_artifacts WHERE id = ?").get(id) as { workspace: string | null } | null;
    if (!home) return [];
    const others = new Set((this.database.query("SELECT id FROM foundry_artifacts WHERE id != ? AND workspace IS ?").all(id, home.workspace) as { id: string }[]).map((row) => row.id));
    if (!others.size) return [];
    const rows = this.database.query("SELECT content FROM turns WHERE content LIKE '%Notes pinned on the Foundry mockup \"%' ORDER BY created_at DESC, rowid DESC LIMIT 60").all() as { content: string }[];
    const found: { on: string; note: string }[] = [];
    for (const row of rows) {
      // A message can carry notes on several mockups, each with its own fence.
      for (const part of row.content.split(/(?=^On “[^\n]*”:$)/m)) {
        const from = /\(id ([\w-]+), v\d+\)/.exec(part)?.[1], on = /^On “([^\n]*)”:$/m.exec(part)?.[1];
        if (!from || !on || !others.has(from)) continue;
        for (const line of part.replace(/(^|\n)`{3,}parts\n[\s\S]*$/, "").split("\n")) {
          const note = /^\d+ · (.+)$/.exec(line.trim())?.[1]?.replace(/\s+/g, " ").trim().slice(0, 240);
          if (note && !found.some((one) => one.on === on && one.note === note)) found.push({ on: on.slice(0, 120), note });
          if (found.length >= limit) return found;
        }
      }
    }
    return found;
  }

  /// Whether a chat ever looked at the person's running app (look_at_page), kept with the chat.
  lookedAtPage(sessionId: string): boolean {
    return this.database.query("SELECT 1 FROM tool_calls JOIN turns ON turns.id = tool_calls.turn_id WHERE turns.session_id = ? AND tool_calls.name = 'look_at_page' AND tool_calls.status = 'completed' LIMIT 1").get(sessionId) !== null;
  }

  /// The windows a chat captured (capture_window), oldest first, kept with the chat so a
  /// restart forgets none: for each, its turn, the window, its picture, and whether a
  /// later step of that turn could have changed what it shows (one of `changing`).
  windowCaptures(sessionId: string, changing: readonly string[] = []): { turnId: string; app: string; title: string; picture: string; changedSince: boolean }[] {
    const names = ["capture_window", ...changing];
    const rows = this.database.query(`SELECT tool_calls.turn_id AS turn_id, tool_calls.name AS name, CASE WHEN tool_calls.name = 'capture_window' THEN tool_calls.result_text END AS result_text
      FROM tool_calls JOIN turns ON turns.id = tool_calls.turn_id
      WHERE turns.session_id = ? AND tool_calls.status = 'completed' AND tool_calls.name IN (${names.map(() => "?").join(",")})
      ORDER BY turns.created_at, tool_calls.rowid`).all(sessionId, ...names) as { turn_id: string; name: string; result_text: string | null }[];
    const captures: { turnId: string; app: string; title: string; picture: string; changedSince: boolean }[] = [];
    for (const row of rows) {
      if (row.name !== "capture_window") { for (const capture of captures) if (capture.turnId === row.turn_id) capture.changedSince = true; continue; }
      const message = windowCaptureMetadata(row.result_text ?? "").message;
      if (typeof message !== "string") continue;
      const { app, title, picture } = JSON.parse(message) as { app: string; title: string; picture: { id: string } };
      captures.push({ turnId: row.turn_id, app, title, picture: picture.id, changedSince: false });
    }
    return captures;
  }

  keepFoundryShot(id: string, image: ImageArtifact): void {
    this.database.query("INSERT INTO foundry_shots(artifact_id,shot_id,descriptor) VALUES (?,?,?) ON CONFLICT(artifact_id,shot_id) DO NOTHING").run(id, image.id, JSON.stringify(image));
  }
  getFoundryShot(id: string, shotId: string): ImageArtifact | null {
    const row = this.database.query("SELECT descriptor FROM foundry_shots WHERE artifact_id = ? AND shot_id = ?").get(id, shotId) as { descriptor: string } | null;
    return row ? JSON.parse(row.descriptor) : null;
  }
  listFoundryShots(id: string): ImageArtifact[] {
    return (this.database.query("SELECT descriptor FROM foundry_shots WHERE artifact_id = ? ORDER BY rowid").all(id) as { descriptor: string }[]).map((row) => JSON.parse(row.descriptor));
  }

  deleteFoundryArtifact(id: string): boolean {
    return this.database.transaction(() => {
      this.database.query("DELETE FROM foundry_data WHERE artifact_id = ?").run(id);
      this.database.query("DELETE FROM foundry_shots WHERE artifact_id = ?").run(id);
      this.database.query("DELETE FROM foundry_versions WHERE artifact_id = ?").run(id);
      return this.database.query("DELETE FROM foundry_artifacts WHERE id = ?").run(id).changes > 0;
    })();
  }

  close(): void {
    this.database.close();
  }

  createSession(title = "New session", workspaceRoot?: string): { session: Session; event: EventEnvelope } {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const result = this.database.transaction(() => {
      let workspaceId: string | null = null;
      if (workspaceRoot) {
        const existing = this.database.query("SELECT id FROM workspaces WHERE root = ?").get(workspaceRoot) as
          | { id: string }
          | null;
        workspaceId = existing?.id ?? crypto.randomUUID();
        if (!existing) {
          this.database.query("INSERT INTO workspaces (id, root, created_at) VALUES (?, ?, ?)")
            .run(workspaceId, workspaceRoot, now);
        }
      }
      this.database
        .query("INSERT INTO sessions (id, title, created_at, updated_at, workspace_id) VALUES (?, ?, ?, ?, ?)")
        .run(id, title, now, now, workspaceId);
      const event = this.insertEvent("session.created", id, null, { title }, now);
      return { session: this.getSessionOrThrow(id), event };
    })();
    this.eventSink?.(result.event);
    return result;
  }

  getSession(id: string): Session | null {
    const row = this.database
      .query(`
        SELECT sessions.id, sessions.title, sessions.created_at, sessions.updated_at,
               sessions.workspace_id, sessions.archived_at, sessions.pinned_at, sessions.back_at, sessions.pr_url, sessions.preferred_model, sessions.preferred_reasoning, sessions.auto_approve, sessions.accept_edits, sessions.orchestrate,
               workspaces.root AS workspace_root
        FROM sessions
        LEFT JOIN workspaces ON workspaces.id = sessions.workspace_id
        WHERE sessions.id = ?
      `)
      .get(id) as SessionRow | null;
    if (!row) return null;
    const turns = this.database
      .query("SELECT * FROM turns WHERE session_id = ? ORDER BY rowid")
      .all(id) as TurnRow[];
    return {
      id: row.id,
      title: row.title,
      autoApprove: row.auto_approve === 1,
      acceptEdits: row.accept_edits === 1,
      orchestrate: row.orchestrate === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      workspace: row.workspace_id && row.workspace_root
        ? { id: row.workspace_id, root: row.workspace_root }
        : null,
      ...(row.archived_at ? { archivedAt: row.archived_at } : {}),
      ...(row.pinned_at ? { pinnedAt: row.pinned_at } : {}),
      ...(row.back_at ? { backAt: row.back_at } : {}),
      ...(row.pr_url ? { prUrl: row.pr_url } : {}),
      ...(row.preferred_model ? { preferredModel: row.preferred_model } : {}),
      ...(row.preferred_reasoning ? { preferredReasoning: row.preferred_reasoning } : {}),
      turns: turns.map(mapTurn),
    };
  }

  listSessions(limit = 100, options: { includeArchived?: boolean; archivedOnly?: boolean } = {}): Session[] {
    const boundedLimit = Math.max(1, Math.min(limit, 100));
    const rows = this.database
      .query(options.archivedOnly
        ? "SELECT id FROM sessions WHERE archived_at IS NOT NULL ORDER BY archived_at DESC, id LIMIT ?"
        : options.includeArchived
        ? "SELECT id FROM sessions ORDER BY updated_at DESC, id LIMIT ?"
        : "SELECT id FROM sessions WHERE archived_at IS NULL ORDER BY updated_at DESC, id LIMIT ?")
      .all(boundedLimit) as Array<{ id: string }>;
    return rows.flatMap((row) => {
      const session = this.getSession(row.id);
      return session ? [session] : [];
    });
  }

  /// What was said, wherever the words are: the newest messages first, each
  /// with the words around the match, the match itself between \u0002 and
  /// \u0003. Archived chats and tool output stay out, as in searchSessions.
  /// The last word matches as you type it ("flick" finds "flicker").
  /// Read more: https://sqlite.org/fts5.html#the_snippet_function
  searchMessages(query: string, limit = 60): MessageHit[] {
    const words = (query.match(/[\p{L}\p{N}_]+/gu) ?? []).slice(0, 12);
    if (!words.length) return [];
    const bounded = Math.max(1, Math.min(limit, 200));
    const rows = this.ftsEnabled
      ? this.database.query(`
          SELECT model_messages.session_id AS sessionId, sessions.title AS title, workspaces.root AS workspace,
                 model_messages.turn_id AS turnId, model_messages.role AS role, model_messages.created_at AS at,
                 snippet(message_search, 0, char(2), char(3), '…', 18) AS snippet
          FROM message_search
          JOIN model_messages ON model_messages.id = message_search.rowid
          JOIN sessions ON sessions.id = model_messages.session_id
          LEFT JOIN workspaces ON workspaces.id = sessions.workspace_id
          WHERE message_search MATCH ? AND sessions.archived_at IS NULL
          ORDER BY model_messages.id DESC LIMIT ?
        `).all(words.map((word, at) => `"${word}"${at === words.length - 1 ? "*" : ""}`).join(" "), bounded) as MessageHit[]
      : (this.database.query(`
          SELECT model_messages.session_id AS sessionId, sessions.title AS title, workspaces.root AS workspace,
                 model_messages.turn_id AS turnId, model_messages.role AS role, model_messages.created_at AS at,
                 model_messages.content AS snippet
          FROM model_messages JOIN sessions ON sessions.id = model_messages.session_id
          LEFT JOIN workspaces ON workspaces.id = sessions.workspace_id
          WHERE sessions.archived_at IS NULL AND model_messages.role IN ('user', 'assistant')
            AND ${words.map(() => "model_messages.content LIKE ? ESCAPE '\\'").join(" AND ")}
          ORDER BY model_messages.id DESC LIMIT ?
        `).all(...words.map((word) => `%${word.replace(/_/g, "\\_")}%`), bounded) as MessageHit[]).map((hit) => ({ ...hit, snippet: around(hit.snippet, words[0]!) }));
    return rows.map((hit) => ({ ...hit, snippet: hit.snippet.replace(/\s+/g, " ").trim() }));
  }

  renameSession(id: string, title: string): { session: Session; event: EventEnvelope } {
    const trimmed = title.trim();
    if (!trimmed) throw new InvalidStateError("Session title cannot be empty");
    if (trimmed.length > 200) throw new InvalidStateError("Session title must be at most 200 characters");
    const result = this.database.transaction(() => {
      this.getSessionOrThrow(id);
      const now = new Date().toISOString();
      this.database.query("UPDATE sessions SET title = ?, updated_at = ? WHERE id = ?").run(trimmed, now, id);
      const event = this.insertEvent("session.renamed", id, null, { title: trimmed }, now);
      return { session: this.getSessionOrThrow(id), event };
    })();
    this.eventSink?.(result.event);
    return result;
  }

  /// A pinned chat leads the sidebar, above its project.
  setSessionPinned(id: string, pinned: boolean): Session {
    return this.database.transaction(() => {
      this.getSessionOrThrow(id);
      this.database.query("UPDATE sessions SET pinned_at = ? WHERE id = ?").run(pinned ? new Date().toISOString() : null, id);
      return this.getSessionOrThrow(id);
    })();
  }

  /// Bring it back later: the chat leaves the list until `at`.
  setSessionBackAt(id: string, at: string | null): Session {
    return this.database.transaction(() => {
      this.getSessionOrThrow(id);
      this.database.query("UPDATE sessions SET back_at = ? WHERE id = ?").run(at, id);
      return this.getSessionOrThrow(id);
    })();
  }

  /// Its pull request on the row: set when a tool opens one, or by hand.
  setSessionPrUrl(id: string, url: string | null): Session {
    return this.database.transaction(() => {
      this.getSessionOrThrow(id);
      this.database.query("UPDATE sessions SET pr_url = ? WHERE id = ?").run(url, id);
      return this.getSessionOrThrow(id);
    })();
  }

  setSessionPreferredModel(id: string, model: string | null): Session {
    return this.setSessionInference(id, { preferredModel: model });
  }

  /// Save the pair atomically. A different model without an explicit effort
  /// resets effort, rather than inheriting an incompatible previous choice.
  setSessionInference(id: string, update: { preferredModel?: string | null; preferredReasoning?: string | null }): Session {
    return this.database.transaction(() => {
      const session = this.getSessionOrThrow(id);
      const model = update.preferredModel === undefined ? session.preferredModel ?? null : update.preferredModel;
      const reasoning = update.preferredReasoning !== undefined ? update.preferredReasoning
        : model !== (session.preferredModel ?? null) ? null : session.preferredReasoning ?? null;
      this.database.query("UPDATE sessions SET preferred_model = ?, preferred_reasoning = ? WHERE id = ?").run(model, reasoning, id);
      return this.getSessionOrThrow(id);
    })();
  }

  /// Old reads are notes up to this message id; null until first decided.
  getForgetThrough(id: string): number | null {
    const row = this.database.query("SELECT forget_through FROM sessions WHERE id = ?").get(id) as { forget_through: number | null } | null;
    return row?.forget_through ?? null;
  }

  setForgetThrough(id: string, messageId: number): void {
    this.database.query("UPDATE sessions SET forget_through = ? WHERE id = ?").run(messageId, id);
  }

  /// When the chat's last model request finished: past a few minutes the
  /// provider's prompt cache is gone, so rewriting old turns costs nothing.
  lastProviderCallAt(sessionId: string): string | null {
    const row = this.database.query(`SELECT MAX(provider_calls.completed_at) AS at FROM provider_calls JOIN turns ON turns.id = provider_calls.turn_id
      WHERE turns.session_id = ? AND provider_calls.completed_at IS NOT NULL`).get(sessionId) as { at: string | null } | null;
    return row?.at ?? null;
  }

  /// A lightweight policy read for every approval and model request. A
  /// deleted or missing session never receives automatic authorization.
  isSessionAutoApprove(id: string): boolean {
    const row = this.database.query("SELECT auto_approve FROM sessions WHERE id = ?").get(id) as { auto_approve: number } | null;
    return row?.auto_approve === 1;
  }

  setSessionAutoApprove(id: string, autoApprove: boolean): { session: Session; event: EventEnvelope | null } {
    if (typeof autoApprove !== "boolean") throw new InvalidStateError("autoApprove must be a boolean");
    const result = this.database.transaction(() => {
      const session = this.getSessionOrThrow(id);
      if (session.autoApprove === autoApprove) return { session, event: null };
      const now = new Date().toISOString();
      this.database.query("UPDATE sessions SET auto_approve = ?, updated_at = ? WHERE id = ?").run(autoApprove ? 1 : 0, now, id);
      const event = this.insertEvent("session.permissions_changed", id, null, { autoApprove }, now);
      return { session: this.getSessionOrThrow(id), event };
    })();
    if (result.event) this.eventSink?.(result.event);
    return result;
  }

  /// Accept edits: file edits run without asking; commands and deletes still ask.
  isSessionAcceptEdits(id: string): boolean {
    const row = this.database.query("SELECT accept_edits FROM sessions WHERE id = ?").get(id) as { accept_edits: number } | null;
    return row?.accept_edits === 1;
  }

  isSessionOrchestrate(id: string): boolean {
    const row = this.database.query("SELECT orchestrate FROM sessions WHERE id = ?").get(id) as { orchestrate: number } | null;
    return row?.orchestrate === 1;
  }

  setSessionOrchestrate(id: string, orchestrate: boolean): Session {
    if (typeof orchestrate !== "boolean") throw new InvalidStateError("orchestrate must be a boolean");
    this.getSessionOrThrow(id);
    this.database.query("UPDATE sessions SET orchestrate = ?, updated_at = ? WHERE id = ?").run(orchestrate ? 1 : 0, new Date().toISOString(), id);
    return this.getSessionOrThrow(id);
  }

  setSessionAcceptEdits(id: string, acceptEdits: boolean): { session: Session; event: EventEnvelope | null } {
    if (typeof acceptEdits !== "boolean") throw new InvalidStateError("acceptEdits must be a boolean");
    const result = this.database.transaction(() => {
      const session = this.getSessionOrThrow(id);
      if (session.acceptEdits === acceptEdits) return { session, event: null };
      const now = new Date().toISOString();
      this.database.query("UPDATE sessions SET accept_edits = ?, updated_at = ? WHERE id = ?").run(acceptEdits ? 1 : 0, now, id);
      const event = this.insertEvent("session.permissions_changed", id, null, { acceptEdits }, now);
      return { session: this.getSessionOrThrow(id), event };
    })();
    if (result.event) this.eventSink?.(result.event);
    return result;
  }

  /// Gives a chat that has no project a folder: its messages stay and its
  /// next turn gets the project's tools. The caller checks trust.
  setSessionWorkspace(id: string, workspaceRoot: string): Session {
    const now = new Date().toISOString();
    return this.database.transaction(() => {
      const session = this.getSessionOrThrow(id);
      if (session.workspace) throw new InvalidStateError("This chat already belongs to a project");
      const existing = this.database.query("SELECT id FROM workspaces WHERE root = ?").get(workspaceRoot) as { id: string } | null;
      const workspaceId = existing?.id ?? crypto.randomUUID();
      if (!existing) this.database.query("INSERT INTO workspaces (id, root, created_at) VALUES (?, ?, ?)").run(workspaceId, workspaceRoot, now);
      this.database.query("UPDATE sessions SET workspace_id = ?, updated_at = ? WHERE id = ?").run(workspaceId, now, id);
      return this.getSessionOrThrow(id);
    })();
  }

  /// Removes a session and everything recorded in it, for good. The caller
  /// makes sure no turn is running in it.
  deleteSession(id: string): void {
    this.database.transaction(() => {
      this.getSessionOrThrow(id);
      // Rows without a cascade, then the session (turns, events, messages,
      // snapshots and commands cascade with it).
      this.database.query("DELETE FROM image_artifacts WHERE session_id = ?").run(id);
      if (this.database.query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'message_search'").get())
        this.database.query("DELETE FROM message_search WHERE session_id = ?").run(id);
      this.database.query("DELETE FROM sessions WHERE id = ?").run(id);
    })();
  }

  /// How much each session holds, for suggesting cleanup: turns by outcome,
  /// files changed and commands run.
  sessionActivity(): Array<{ id: string; title: string; workspace: string | null; createdAt: string; updatedAt: string; archivedAt: string | null; turns: number; completed: number; active: number; files: number; commands: number }> {
    return (this.database.query(`
      SELECT s.id, s.title, w.root AS workspace, s.created_at AS createdAt, s.updated_at AS updatedAt, s.archived_at AS archivedAt,
        (SELECT COUNT(*) FROM turns t WHERE t.session_id = s.id AND t.kind = 'chat') AS turns,
        (SELECT COUNT(*) FROM turns t WHERE t.session_id = s.id AND t.kind = 'chat' AND t.status = 'completed') AS completed,
        (SELECT COUNT(*) FROM turns t WHERE t.session_id = s.id AND t.status IN ('queued', 'running')) AS active,
        (SELECT COUNT(DISTINCT file_path) FROM turn_snapshots ts WHERE ts.session_id = s.id) AS files,
        (SELECT COUNT(*) FROM command_runs c WHERE c.session_id = s.id) AS commands
      FROM sessions s LEFT JOIN workspaces w ON w.id = s.workspace_id
      ORDER BY s.updated_at DESC
    `).all() as ReturnType<DemesneStore["sessionActivity"]>);
  }

  /// The chat turns started between two times, oldest first, with the files
  /// each changed (Today, pass 299: the day's record). Compactions and
  /// theme turns are left out.
  dayTurns(fromIso: string, toIso: string): Array<{ sessionId: string; status: string; createdAt: string; completedAt: string | null; fromRoutine: string | null; said: string; files: string[] }> {
    const rows = this.database.query(`
      SELECT t.id, t.session_id AS sessionId, t.status, t.created_at AS createdAt, t.completed_at AS completedAt, t.from_routine AS fromRoutine, substr(t.response_text, 1, 800) AS said
      FROM turns t WHERE t.created_at >= ? AND t.created_at < ? AND t.kind = 'chat' ORDER BY t.created_at
    `).all(fromIso, toIso) as Array<{ id: string; sessionId: string; status: string; createdAt: string; completedAt: string | null; fromRoutine: string | null; said: string }>;
    const files = new Map<string, string[]>();
    for (const row of this.database.query(`
      SELECT ts.turn_id AS turnId, ts.file_path AS path FROM turn_snapshots ts JOIN turns t ON t.id = ts.turn_id
      WHERE t.created_at >= ? AND t.created_at < ? AND t.kind = 'chat'
    `).all(fromIso, toIso) as Array<{ turnId: string; path: string }>) files.set(row.turnId, [...(files.get(row.turnId) ?? []), row.path]);
    return rows.map(({ id, ...row }) => ({ ...row, files: files.get(id) ?? [] }));
  }

  /// When the first chat turn of all started, or null with none.
  firstTurnAt(): string | null {
    return (this.database.query("SELECT MIN(created_at) AS at FROM turns WHERE kind = 'chat'").get() as { at: string | null } | null)?.at ?? null;
  }

  archiveSession(id: string): { session: Session; event: EventEnvelope } {
    const result = this.database.transaction(() => {
      const session = this.getSessionOrThrow(id);
      if (session.archivedAt) throw new InvalidStateError("Session is already archived");
      const now = new Date().toISOString();
      this.database.query("UPDATE sessions SET archived_at = ? WHERE id = ?").run(now, id);
      const event = this.insertEvent("session.archived", id, null, {}, now);
      return { session: this.getSessionOrThrow(id), event };
    })();
    this.eventSink?.(result.event);
    return result;
  }

  /// Brings an archived chat back to the list.
  restoreSession(id: string): { session: Session; event: EventEnvelope } {
    const result = this.database.transaction(() => {
      const session = this.getSessionOrThrow(id);
      if (!session.archivedAt) throw new InvalidStateError("Session is not archived");
      const now = new Date().toISOString();
      this.database.query("UPDATE sessions SET archived_at = NULL WHERE id = ?").run(id);
      const event = this.insertEvent("session.restored", id, null, {}, now);
      return { session: this.getSessionOrThrow(id), event };
    })();
    this.eventSink?.(result.event);
    return result;
  }

  /// Title and transcript search. Transcript matches use FTS5 when the SQLite
  /// build provides it and a bounded LIKE scan otherwise; both cover user and
  /// assistant messages only, never tool output or hidden reasoning.
  searchSessions(query: string, limit = 20): Session[] {
    const trimmed = query.trim();
    if (!trimmed) return this.listSessions(limit);
    const bounded = Math.max(1, Math.min(limit, 100));
    const ids = new Set<string>();
    const escaped = trimmed.replace(/[\\%_]/g, (character) => `\\${character}`);
    const like = `%${escaped}%`;
    const titleRows = this.database.query(
      "SELECT id FROM sessions WHERE archived_at IS NULL AND title LIKE ? ESCAPE '\\' ORDER BY updated_at DESC LIMIT ?",
    ).all(like, bounded) as Array<{ id: string }>;
    for (const row of titleRows) ids.add(row.id);

    if (this.ftsEnabled) {
      // Bare quotes would be a syntax error in MATCH; drop them and let the
      // remaining terms run as an AND query.
      const matchQuery = trimmed.replace(/["']/g, " ").replace(/\s+/g, " ").trim();
      if (matchQuery) {
        try {
          const rows = this.database.query(`
            SELECT DISTINCT sessions.id AS id
            FROM message_search
            JOIN sessions ON sessions.id = message_search.session_id
            WHERE message_search MATCH ? AND sessions.archived_at IS NULL
            ORDER BY sessions.updated_at DESC LIMIT ?
          `).all(matchQuery, bounded) as Array<{ id: string }>;
          for (const row of rows) ids.add(row.id);
        } catch {
          // Malformed full-text queries fall back to the title matches.
        }
      }
    } else {
      const rows = this.database.query(`
        SELECT DISTINCT model_messages.session_id AS id
        FROM model_messages
        JOIN sessions ON sessions.id = model_messages.session_id
        WHERE sessions.archived_at IS NULL
          AND model_messages.role IN ('user', 'assistant')
          AND model_messages.content LIKE ? ESCAPE '\\'
        ORDER BY sessions.updated_at DESC LIMIT ?
      `).all(like, bounded) as Array<{ id: string }>;
      for (const row of rows) ids.add(row.id);
    }

    return [...ids]
      .flatMap((id) => {
        const session = this.getSession(id);
        return session ? [session] : [];
      })
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
      .slice(0, bounded);
  }

  /// Structured transcript export: each turn's request plus its visible
  /// assistant responses. Hidden reasoning and tool output are excluded.
  getSessionExport(id: string): { session: Session; turns: SessionExportTurn[] } {
    const session = this.getSessionOrThrow(id);
    const rows = this.database.query(`
      SELECT turns.id, turns.content, turns.status, turns.created_at,
             model_messages.content AS response
      FROM turns
      LEFT JOIN model_messages
        ON model_messages.turn_id = turns.id AND model_messages.role = 'assistant'
      WHERE turns.session_id = ?
      ORDER BY turns.rowid, model_messages.id
    `).all(id) as Array<{
      id: string;
      content: string;
      status: TurnStatus;
      created_at: string;
      response: string | null;
    }>;
    const turns: SessionExportTurn[] = [];
    for (const row of rows) {
      const last = turns.at(-1);
      if (last && last.id === row.id) {
        if (row.response) last.responses.push(row.response);
        continue;
      }
      turns.push({
        id: row.id,
        content: row.content,
        status: row.status,
        createdAt: row.created_at,
        responses: row.response ? [row.response] : [],
      });
    }
    return { session, turns };
  }

  /// Sessions with a queued or running turn, oldest turn first. Used by the
  /// daemon status route.
  listActiveTurns(): Array<{
    sessionId: string;
    title: string;
    workspaceRoot: string | null;
    turnId: string;
    status: TurnStatus;
    createdAt: string;
    updatedAt: string;
  }> {
    const rows = this.database.query(`
      SELECT turns.id AS turn_id, turns.status AS status, turns.created_at AS created_at,
             sessions.id AS session_id, sessions.title AS title, sessions.updated_at AS updated_at,
             workspaces.root AS workspace_root
      FROM turns
      JOIN sessions ON sessions.id = turns.session_id
      LEFT JOIN workspaces ON workspaces.id = sessions.workspace_id
      WHERE turns.status IN ('queued', 'running')
      ORDER BY turns.created_at, turns.rowid
    `).all() as Array<{
      turn_id: string;
      status: TurnStatus;
      created_at: string;
      session_id: string;
      title: string;
      updated_at: string;
      workspace_root: string | null;
    }>;
    return rows.map((row) => ({
      sessionId: row.session_id,
      title: row.title,
      workspaceRoot: row.workspace_root,
      turnId: row.turn_id,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  getSessionState(id: string): {
    session: Session;
    lastEventId: number;
    pendingPermissions: PendingPermissionSnapshot[];
    pendingQuestions: QuestionState[];
    answeredQuestions: QuestionState[];
    latestProviderCall: ProviderCallSnapshot | null;
    checkpoint: SessionCheckpoint | null;
    rewinds: SessionRewindState[];
  } | null {
    return this.database.transaction(() => {
      const session = this.getSession(id);
      if (!session) return null;
      const latest = this.database
        .query("SELECT COALESCE(MAX(id), 0) AS id FROM events WHERE session_id = ?")
        .get(id) as { id: number };
      const rows = this.database.query(`
        SELECT tool_calls.permission_id, tool_calls.id AS tool_call_id, tool_calls.turn_id,
               tool_calls.name, tool_calls.arguments_json
        FROM tool_calls
        JOIN turns ON turns.id = tool_calls.turn_id
        WHERE turns.session_id = ? AND tool_calls.status = 'pending' AND tool_calls.permission_status = 'pending'
        ORDER BY tool_calls.created_at, tool_calls.id
      `).all(id) as Array<{
        permission_id: string;
        tool_call_id: string;
        turn_id: string;
        name: string;
        arguments_json: string;
      }>;
      const latestProviderCall = this.database.query(`
        SELECT provider_calls.*
        FROM provider_calls
        JOIN turns ON turns.id = provider_calls.turn_id
        WHERE turns.session_id = ? AND provider_calls.status = 'completed'
        ORDER BY provider_calls.rowid DESC
        LIMIT 1
      `).get(id) as ProviderCallRow | null;
      const checkpoint = this.getSessionCheckpoint(id);
      const snapshot = latestProviderCall ? mapProviderCallSnapshot(latestProviderCall) : null;
      // The meter follows the checkpoint once compacted: a summarizing call
      // shares its turn, and a checkpoint stitched from notes (no call) is newer.
      if (snapshot && checkpoint && (checkpoint.turnId === latestProviderCall?.turn_id
        || (checkpoint.notes && checkpoint.createdAt >= (latestProviderCall as ProviderCallRow & { started_at: string }).started_at))) snapshot.contextPlan = checkpoint.contextPlan;
      return {
        session,
        lastEventId: latest.id,
        latestProviderCall: snapshot,
        checkpoint,
        rewinds: this.rewindStates(id),
        versions: this.turnVersions(id),
        pendingQuestions: this.userQuestions.list(id),
        answeredQuestions: this.userQuestions.answered(id),
        pendingPermissions: rows.map((row) => {
          const rule = derivePersistedRule(row.name, row.arguments_json);
          return {
            id: row.permission_id,
            turnId: row.turn_id,
            toolCallId: row.tool_call_id,
            summary: `${row.name}: ${row.arguments_json}`.slice(0, 500),
            rule,
            allowedBefore: rule ? this.allowedBefore(id, rule) : 0,
          };
        }),
      };
    })();
  }

  getTurn(id: string): Turn | null {
    const row = this.database.query("SELECT * FROM turns WHERE id = ?").get(id) as TurnRow | null;
    return row ? mapTurn(row) : null;
  }

  /// Why a turn stopped, in the words it stopped with; null while it runs or when it finished.
  turnStopReason(id: string): string | null {
    const row = this.database.query(`SELECT payload FROM events WHERE session_id = (SELECT session_id FROM turns WHERE id = ?1) AND turn_id = ?1
      AND type IN ('turn.failed', 'turn.cancelled', 'turn.interrupted') ORDER BY id DESC LIMIT 1`).get(id) as { payload: string } | null;
    const message = row && (JSON.parse(row.payload) as { message?: unknown }).message;
    return typeof message === "string" && message ? message : null;
  }

  /// A chat's first turn, without reading the rest of it.
  firstTurn(sessionId: string): Turn | null {
    const row = this.database.query("SELECT * FROM turns WHERE session_id = ? ORDER BY created_at, rowid LIMIT 1").get(sessionId) as TurnRow | null;
    return row ? mapTurn(row) : null;
  }

  appendModelMessage(turnId: string, message: Exclude<ModelMessage, { role: "system" }>): StoredModelMessage {
    const turn = this.getTurnOrThrow(turnId);
    if (turn.status !== "running") throw new InvalidStateError(`Turn cannot receive model context from ${turn.status}`);
    const toolCallId = message.role === "tool" ? message.toolCallId : null;
    const toolCallsJson = message.role === "assistant" && message.toolCalls?.length
      ? JSON.stringify(message.toolCalls)
      : null;
    const result = this.database.query(`
      INSERT INTO model_messages (session_id, turn_id, role, content, tool_call_id, tool_calls_json, created_at, image_artifact_ids_json, responses_json, notes_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      turn.sessionId,
      turnId,
      message.role,
      message.content,
      toolCallId,
      toolCallsJson,
      new Date().toISOString(),
      (message.role === "tool" || message.role === "user") && message.imageArtifactIds?.length ? JSON.stringify(message.imageArtifactIds) : null,
      message.role === "assistant" && message.responses ? JSON.stringify(message.responses) : null,
      message.role === "user" && message.notes?.length ? JSON.stringify(message.notes) : null,
    );
    if (message.role === "assistant" && message.content) this.proseEnded.add(turnId);
    return { id: Number(result.lastInsertRowid), turnId, message };
  }

  getCompletedModelTranscript(sessionId: string): StoredModelMessage[] {
    return this.readModelTranscript(sessionId, false);
  }

  /// Terminal turns retain useful findings even when they did not finish the
  /// task. Reconstruct only complete tool exchanges for the next model request.
  getModelContextTranscript(sessionId: string): StoredModelMessage[] {
    return this.readModelTranscript(sessionId, true);
  }

  /// One chat turn's model messages, compacted or not: what recall_turn brings back.
  /// A turn's reasoning text, all of it (an agent tool's steps arrive this way).
  turnReasoning(turnId: string): string {
    return (this.database.query("SELECT payload FROM events WHERE turn_id = ? AND type = 'reasoning.delta' ORDER BY id").all(turnId) as Array<{ payload: string }>)
      .map((row) => { try { const delta = (JSON.parse(row.payload) as { delta?: unknown }).delta; return typeof delta === "string" ? delta : ""; } catch { return ""; } }).join("");
  }

  getTurnModelMessages(sessionId: string, turnId: string): ModelMessage[] {
    const rows = this.database.query(`
      SELECT model_messages.id, model_messages.turn_id, model_messages.role, model_messages.content,
              model_messages.tool_call_id, model_messages.tool_calls_json, model_messages.image_artifact_ids_json, model_messages.responses_json, model_messages.notes_json
      FROM model_messages JOIN turns ON turns.id = model_messages.turn_id
      WHERE model_messages.session_id = ? AND model_messages.turn_id = ? AND turns.kind = 'chat'
      ORDER BY model_messages.id
    `).all(sessionId, turnId) as ModelMessageRow[];
    return rows.map((row) => mapModelMessage(row).message);
  }

  private readModelTranscript(sessionId: string, includeStopped: boolean): StoredModelMessage[] {
    const session = this.getSessionOrThrow(sessionId);
    const rows = this.database.query(`
      SELECT model_messages.id, model_messages.turn_id, model_messages.role, model_messages.content,
              model_messages.tool_call_id, model_messages.tool_calls_json, model_messages.image_artifact_ids_json, model_messages.responses_json, model_messages.notes_json
      FROM model_messages
      JOIN turns ON turns.id = model_messages.turn_id
      JOIN sessions ON sessions.id = model_messages.session_id
      WHERE model_messages.session_id = ?
        AND (turns.status = 'completed' OR (? AND turns.status IN ('failed', 'cancelled', 'interrupted')))
        AND turns.kind = 'chat'
        AND (sessions.context_start_message_id IS NULL OR model_messages.id >= sessions.context_start_message_id)
        AND NOT EXISTS (SELECT 1 FROM session_rewinds r WHERE r.session_id = model_messages.session_id AND r.redone_at IS NULL
          AND model_messages.id > r.cut_message_id AND model_messages.id <= r.until_message_id)
        AND NOT EXISTS (SELECT 1 FROM turn_versions v WHERE v.turn_id = model_messages.turn_id AND v.chosen = 0)
      ORDER BY model_messages.id
    `).all(sessionId, includeStopped ? 1 : 0) as ModelMessageRow[];
    // The model learns where you stopped it: a step rewind ends mid-turn.
    const stops = new Map(this.activeRewinds(sessionId).filter((rewind) => rewind.toolCallId)
      .map((rewind) => [rewind.cutMessageId, rewind.files.map((file) => file.path)]));
    const reverted = this.database.query("SELECT turn_id, file_path FROM turn_snapshots WHERE session_id = ? AND reverted_at IS NOT NULL")
      .all(sessionId) as { turn_id: string; file_path: string }[];
    const transcript = rows.flatMap((row, index): StoredModelMessage[] => {
      const message = mapModelMessage(row);
      const stop = stops.get(row.id);
      if (stop) return [message, { id: row.id, turnId: row.turn_id, message: { role: "assistant",
        content: `Recorded user rewind: the user rewound the conversation to this point. Everything after it was undone${stop.length ? ` and ${JSON.stringify(stop)} were put back as they were here` : ""}. Wait for the user's next message. If it says why they undid it and the reason would hold for similar work, keep it as a lesson (remember with learned: "lesson").` } }];
      if (rows[index + 1]?.turn_id === row.turn_id) return [message];
      const paths = reverted.filter((file) => file.turn_id === row.turn_id).map((file) => file.file_path);
      return paths.length ? [message, { id: row.id, turnId: row.turn_id, message: { role: "assistant",
        content: `Recorded user undo: changes to ${JSON.stringify(paths)} from this turn were later reverted. Historical tool results describe the state before undo; inspect current files before further changes.` } }] : [message];
    });
    if (!includeStopped) return transcript;
    const outcomes = new Map((this.database.query(`SELECT turn_id, payload FROM events WHERE session_id = ?
      AND type IN ('turn.failed', 'turn.cancelled', 'turn.interrupted') ORDER BY id`).all(sessionId) as { turn_id: string; payload: string }[])
      .map((row) => [row.turn_id, JSON.parse(row.payload).message as string | undefined]));
    const byTurn = new Map<string, StoredModelMessage[]>();
    for (const entry of transcript) {
      const messages = byTurn.get(entry.turnId) ?? [];
      messages.push(entry);
      byTurn.set(entry.turnId, messages);
    }
    const normalized: StoredModelMessage[] = [];
    for (const turn of session.turns) {
      const messages = byTurn.get(turn.id) ?? [];
      if (turn.status === "completed" || messages.length === 0) { normalized.push(...messages); continue; }
      for (let index = 0; index < messages.length; index++) {
        const entry = messages[index]!;
        if (entry.message.role === "tool") continue; // Orphaned results are not valid provider input.
        if (entry.message.role === "assistant" && entry.message.toolCalls?.length) {
          const results: StoredModelMessage[] = [];
          while (messages[index + 1]?.message.role === "tool") results.push(messages[++index]!);
          const calls = entry.message.toolCalls.filter((call) => results.filter((result) => result.message.role === "tool" && result.message.toolCallId === call.id).length === 1);
          if (calls.length) {
            normalized.push({ ...entry, message: { ...entry.message, toolCalls: calls } });
            for (const call of calls) normalized.push(results.find((result) => result.message.role === "tool" && result.message.toolCallId === call.id)!);
          } else if (entry.message.content) normalized.push({ ...entry, message: { role: "assistant", content: entry.message.content } });
        } else normalized.push(entry);
      }
      normalized.push({ id: messages.at(-1)!.id, turnId: turn.id, message: { role: "assistant", content:
        `Historical turn ended ${turn.status}${outcomes.get(turn.id) ? `: ${outcomes.get(turn.id)!.slice(0, 2000)}` : "."} Its output may be incomplete. Continue from the recorded findings and verify current files before repeating changes; do not assume the task was completed.` } });
    }
    return normalized;
  }

  recordSnapshot(turnId: string, files: SnapshotFile[]): void {
    if (files.length === 0) return;
    this.database.transaction(() => {
      const turn = this.getTurnOrThrow(turnId);
      if (turn.status !== "running") throw new InvalidStateError("Snapshots require a running turn");
      for (const file of files) {
        this.database.query(`
          INSERT OR IGNORE INTO turn_snapshots (session_id, turn_id, file_path, kind, content)
          VALUES (?, ?, ?, ?, ?)
        `).run(turn.sessionId, turnId, file.path, file.existed ? "file" : "absent", file.data);
      }
    })();
  }

  recordSnapshotPostState(turnId: string, files: SnapshotFile[]): void {
    this.database.transaction(() => {
      const turn = this.getTurnOrThrow(turnId);
      if (turn.status !== "running") throw new InvalidStateError("Snapshot post-state requires a running turn");
      for (const file of files) {
        const updated = this.database.query(`
          UPDATE turn_snapshots SET post_kind = ?, post_hash = ?
          WHERE turn_id = ? AND file_path = ?
        `).run(file.existed ? "file" : "absent", file.postHash ?? null, turnId, file.path);
        if (Number(updated.changes) !== 1) throw new InvalidStateError(`Snapshot is missing for ${file.path}`);
      }
    })();
  }

  /// Returns a turn's un-reverted snapshot files. Without `turnId` the latest
  /// completed turn that still has un-reverted files is used.
  undoableTurn(sessionId: string, turnId?: string): { turnId: string; files: SnapshotFile[] } | null {
    const row = turnId
      ? this.database.query(`
          SELECT t.id AS turn_id
          FROM turns t
          WHERE t.id = ? AND t.session_id = ? AND t.status = 'completed'
            AND EXISTS (SELECT 1 FROM turn_snapshots s WHERE s.turn_id = t.id AND s.reverted_at IS NULL)
        `).get(turnId, sessionId) as { turn_id: string } | null
      : this.database.query(`
          SELECT t.id AS turn_id
          FROM turns t
          WHERE t.session_id = ? AND t.status = 'completed' AND t.reverted_at IS NULL
            AND EXISTS (SELECT 1 FROM turn_snapshots s WHERE s.turn_id = t.id AND s.reverted_at IS NULL)
          ORDER BY t.completed_at DESC, t.rowid DESC
          LIMIT 1
        `).get(sessionId) as { turn_id: string } | null;
    if (!row) return null;
    const files = this.database
      .query(`
        SELECT file_path, kind, content, post_kind, post_hash, reverted_at
        FROM turn_snapshots WHERE turn_id = ? AND reverted_at IS NULL ORDER BY rowid
      `)
      .all(row.turn_id) as SnapshotRow[];
    return { turnId: row.turn_id, files: files.map(mapSnapshotFile) };
  }

  /// Every snapshot for a turn, including reverted files, for change review.
  snapshotsForTurn(sessionId: string, turnId: string): SnapshotFile[] | null {
    const turn = this.getTurn(turnId);
    if (!turn || turn.sessionId !== sessionId) return null;
    const files = this.database
      .query(`
        SELECT file_path, kind, content, post_kind, post_hash, reverted_at
        FROM turn_snapshots WHERE turn_id = ? ORDER BY rowid
      `)
      .all(turnId) as SnapshotRow[];
    return files.map(mapSnapshotFile);
  }

  /// Marks files reverted. The turn itself is marked reverted only once every
  /// snapshot file has been reverted, so partial reverts stay undoable.
  /// Where a rewind to this step (or, with no tool call, to just before this
  /// message) would cut. A step cuts after its whole batch of tool calls, so
  /// no tool call is left without its result.
  rewindCut(sessionId: string, turnId: string, toolCallId?: string): RewindCut {
    const turn = this.getTurn(turnId);
    if (!turn || turn.sessionId !== sessionId) throw new NotFoundError(`Turn not found: ${turnId}`);
    if (turn.kind) throw new InvalidStateError("Only conversation turns can be rewound");
    const messages = this.database.query("SELECT id, role, tool_call_id, tool_calls_json FROM model_messages WHERE turn_id = ? ORDER BY id")
      .all(turnId) as Array<{ id: number; role: string; tool_call_id: string | null; tool_calls_json: string | null }>;
    if (!toolCallId) {
      const created = this.database.query("SELECT id FROM events WHERE turn_id = ? AND type = 'turn.created'").get(turnId) as { id: number } | null;
      if (!created) throw new InvalidStateError("This message has no recorded start");
      const before = this.database.query(`SELECT COALESCE(MAX(m.id), 0) AS id FROM model_messages m
        JOIN events e ON e.turn_id = m.turn_id AND e.type = 'turn.created' WHERE m.session_id = ? AND e.id < ?`).get(sessionId, created.id) as { id: number };
      return { turnId, toolCallId: null, cutEventId: created.id - 1, cutMessageId: before.id };
    }
    // Steps carry our own ids; the model's messages carry the provider's,
    // which can repeat within a turn, so match the same occurrence.
    const calls = this.database.query("SELECT id, provider_call_id, provider_tool_call_id FROM tool_calls WHERE turn_id = ? ORDER BY created_at, rowid")
      .all(turnId) as Array<{ id: string; provider_call_id: string; provider_tool_call_id: string }>;
    const call = calls.find((item) => item.id === toolCallId);
    if (!call) throw new InvalidStateError("That step can't be rewound to");
    const occurrence = calls.filter((item) => item.provider_tool_call_id === call.provider_tool_call_id).indexOf(call);
    const asked = messages.filter((message) => message.role === "assistant" && message.tool_calls_json
      && (JSON.parse(message.tool_calls_json) as Array<{ id: string }>).some((item) => item.id === call.provider_tool_call_id))[occurrence];
    if (!asked) throw new InvalidStateError("That step can't be rewound to");
    const batch = (JSON.parse(asked.tool_calls_json!) as Array<{ id: string }>).map((item) => item.id);
    const results: number[] = [];
    for (const id of batch) {
      const result = messages.find((message) => message.id > asked.id && message.role === "tool" && message.tool_call_id === id);
      if (!result) throw new InvalidStateError("That step hasn't finished");
      results.push(result.id);
    }
    const ours = calls.filter((item) => item.provider_call_id === call.provider_call_id && batch.includes(item.provider_tool_call_id)).map((item) => item.id);
    const placeholders = ours.map(() => "?").join(", ");
    const settled = this.database.query(`SELECT MAX(id) AS id FROM events WHERE turn_id = ? AND type IN ('tool.call_completed', 'tool.call_failed', 'tool.call_denied', 'tool.call_cancelled', 'tool.call_interrupted')
      AND json_extract(payload, '$.toolCallId') IN (${placeholders})`).get(turnId, ...ours) as { id: number | null };
    if (!settled.id) throw new InvalidStateError("That step hasn't finished");
    return { turnId, toolCallId: ours.at(-1)!, cutEventId: settled.id, cutMessageId: Math.max(...results) };
  }

  /// The file edits recorded after a cut, oldest first, leaving out edits an
  /// earlier rewind already took back.
  rewindableChanges(sessionId: string, afterEventId: number): Array<{ eventId: number; turnId: string | null; name: string; changes: ToolFileChange[] }> {
    const hidden = this.activeRewinds(sessionId);
    return (this.database.query("SELECT * FROM events WHERE session_id = ? AND id > ? AND type = 'tool.call_completed' ORDER BY id")
      .all(sessionId, afterEventId) as EventRow[]).map(mapEvent)
      .filter((event) => !hidden.some((rewind) => event.eventId > rewind.cutEventId && event.eventId <= rewind.untilEventId))
      .map((event) => ({ eventId: event.eventId, turnId: event.turnId, name: String(event.payload.name ?? ""),
        changes: Array.isArray(event.payload.changes) ? event.payload.changes as ToolFileChange[] : [] }));
  }

  /// The first model message the next request reads (0 with no summary).
  contextStartMessageId(sessionId: string): number {
    const row = this.database.query("SELECT context_start_message_id AS id FROM sessions WHERE id = ?").get(sessionId) as { id: number | null } | null;
    return row?.id ?? 0;
  }

  /// The turns a rewind folds away: those started after its cut, up to
  /// where the session stood when it ran.
  rewoundTurnIds(sessionId: string, rewind: Pick<SessionRewind, "cutEventId" | "untilEventId">): string[] {
    return (this.database.query("SELECT turn_id FROM events WHERE session_id = ? AND type = 'turn.created' AND id > ? AND id <= ? ORDER BY id")
      .all(sessionId, rewind.cutEventId, rewind.untilEventId) as Array<{ turn_id: string }>).map((row) => row.turn_id);
  }

  rewindStates(sessionId: string): SessionRewindState[] {
    const redoable = this.redoableRewind(sessionId)?.id;
    return this.activeRewinds(sessionId).map((rewind) => ({
      id: rewind.id, turnId: rewind.turnId, toolCallId: rewind.toolCallId, hiddenTurnIds: this.rewoundTurnIds(sessionId, rewind),
      files: rewind.files.map((file) => file.path), commands: rewind.commands, redoable: rewind.id === redoable,
    }));
  }

  /// Ask again: each message answered more than once, its answers oldest first.
  turnVersions(sessionId: string): TurnVersions[] {
    const rows = this.database.query("SELECT turn_id, group_id, chosen FROM turn_versions WHERE session_id = ? ORDER BY created_at, rowid")
      .all(sessionId) as Array<{ turn_id: string; group_id: string; chosen: number }>;
    const groups = new Map<string, TurnVersions>();
    for (const row of rows) {
      const group = groups.get(row.group_id) ?? { groupId: row.group_id, turnIds: [], chosen: "" };
      group.turnIds.push(row.turn_id);
      if (row.chosen) group.chosen = row.turn_id;
      groups.set(row.group_id, group);
    }
    return [...groups.values()];
  }

  /// The answers a turn shares its spot with (just itself when never asked again).
  turnVersionGroup(sessionId: string, turnId: string): TurnVersions {
    return this.turnVersions(sessionId).find((group) => group.turnIds.includes(turnId)) ?? { groupId: turnId, turnIds: [turnId], chosen: turnId };
  }

  /// Whether a turn changed any file (its undo snapshots).
  turnChangedFiles(turnId: string): boolean {
    return Boolean(this.database.query("SELECT 1 FROM turn_snapshots WHERE turn_id = ? LIMIT 1").get(turnId));
  }

  /// A new answer to the same message joins the old one's spot and is chosen.
  recordTurnVersion(sessionId: string, ofTurnId: string, newTurnId: string): EventEnvelope {
    const event = this.database.transaction(() => {
      const now = new Date().toISOString();
      const group = this.turnVersionGroup(sessionId, ofTurnId).groupId;
      this.database.query("INSERT OR IGNORE INTO turn_versions (turn_id, group_id, session_id, chosen, created_at) VALUES (?, ?, ?, 0, ?)").run(ofTurnId, group, sessionId, now);
      this.database.query("UPDATE turn_versions SET chosen = 0 WHERE group_id = ? AND session_id = ?").run(group, sessionId);
      this.database.query("INSERT INTO turn_versions (turn_id, group_id, session_id, chosen, created_at) VALUES (?, ?, ?, 1, ?)").run(newTurnId, group, sessionId, now);
      return this.insertEvent("session.version_chosen", sessionId, null, { ...this.turnVersionGroup(sessionId, newTurnId) }, now);
    })();
    this.eventSink?.(event);
    return event;
  }

  /// Leave a different answer showing: the model reads that one from now on.
  chooseTurnVersion(sessionId: string, turnId: string): EventEnvelope {
    const event = this.database.transaction(() => {
      const group = this.turnVersionGroup(sessionId, turnId);
      if (group.turnIds.length < 2) throw new InvalidStateError("This message has only one answer");
      this.database.query("UPDATE turn_versions SET chosen = CASE WHEN turn_id = ? THEN 1 ELSE 0 END WHERE group_id = ? AND session_id = ?").run(turnId, group.groupId, sessionId);
      return this.insertEvent("session.version_chosen", sessionId, null, { ...this.turnVersionGroup(sessionId, turnId) }, new Date().toISOString());
    })();
    this.eventSink?.(event);
    return event;
  }

  activeRewinds(sessionId: string): SessionRewind[] {
    return (this.database.query("SELECT * FROM session_rewinds WHERE session_id = ? AND redone_at IS NULL ORDER BY created_at, rowid")
      .all(sessionId) as RewindRow[]).map(mapRewind);
  }

  /// Records a rewind whose files are already back on disk: later turns'
  /// undo snapshots retire with it, and the window hears about it.
  recordRewind(sessionId: string, cut: RewindCut, files: RewindFile[], commands: number): { rewind: SessionRewind; event: EventEnvelope } {
    const result = this.database.transaction(() => {
      const now = new Date().toISOString(), id = crypto.randomUUID();
      const until = this.database.query("SELECT COALESCE(MAX(id), 0) AS id FROM events WHERE session_id = ?").get(sessionId) as { id: number };
      const message = this.database.query("SELECT COALESCE(MAX(id), 0) AS id FROM model_messages WHERE session_id = ?").get(sessionId) as { id: number };
      // Whole turns after the cut can't be undone on their own any more.
      const later = this.database.query(`SELECT s.turn_id, s.file_path FROM turn_snapshots s
        JOIN events e ON e.turn_id = s.turn_id AND e.type = 'turn.created'
        WHERE s.session_id = ? AND s.reverted_at IS NULL AND e.id > ?`).all(sessionId, cut.cutEventId) as Array<{ turn_id: string; file_path: string }>;
      for (const snapshot of later) this.database.query("UPDATE turn_snapshots SET reverted_at = ? WHERE turn_id = ? AND file_path = ?").run(now, snapshot.turn_id, snapshot.file_path);
      const event = this.insertEvent("session.rewound", sessionId, null, {
        rewindId: id, turnId: cut.turnId, toolCallId: cut.toolCallId, hiddenTurnIds: this.rewoundTurnIds(sessionId, { cutEventId: cut.cutEventId, untilEventId: until.id }),
        files: files.map((file) => file.path), commands,
      }, now);
      this.database.query(`INSERT INTO session_rewinds (id, session_id, turn_id, tool_call_id, cut_event_id, until_event_id, cut_message_id, until_message_id, files_json, snapshots_json, commands, event_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(id, sessionId, cut.turnId, cut.toolCallId, cut.cutEventId, until.id, cut.cutMessageId, message.id,
        JSON.stringify(files), JSON.stringify(later), commands, event.eventId, now);
      this.database.query("UPDATE sessions SET updated_at = ? WHERE id = ?").run(now, sessionId);
      return { rewind: this.getRewind(id)!, event };
    })();
    this.eventSink?.(result.event);
    return result;
  }

  getRewind(id: string): SessionRewind | null {
    const row = this.database.query("SELECT * FROM session_rewinds WHERE id = ?").get(id) as RewindRow | null;
    return row ? mapRewind(row) : null;
  }

  /// The rewind Redo can still bring back: the latest one, until a new
  /// message is sent after it.
  redoableRewind(sessionId: string): SessionRewind | null {
    const row = this.database.query(`SELECT * FROM session_rewinds r WHERE r.session_id = ? AND r.redone_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM events e WHERE e.session_id = r.session_id AND e.type = 'turn.created' AND e.id > r.event_id)
      ORDER BY r.created_at DESC, r.rowid DESC LIMIT 1`).get(sessionId) as RewindRow | null;
    if (!row) return null;
    const latest = this.activeRewinds(sessionId).at(-1);
    return latest?.id === row.id ? mapRewind(row) : null;
  }

  /// Marks a rewind redone once its files are back: its turns' undo
  /// snapshots return and the model sees its messages again.
  markRewindRedone(sessionId: string, rewindId: string): EventEnvelope {
    const event = this.database.transaction(() => {
      const now = new Date().toISOString();
      const row = this.database.query("SELECT snapshots_json FROM session_rewinds WHERE id = ? AND session_id = ? AND redone_at IS NULL").get(rewindId, sessionId) as { snapshots_json: string } | null;
      if (!row) throw new InvalidStateError("Nothing to redo");
      for (const snapshot of JSON.parse(row.snapshots_json) as Array<{ turn_id: string; file_path: string }>)
        this.database.query("UPDATE turn_snapshots SET reverted_at = NULL WHERE turn_id = ? AND file_path = ?").run(snapshot.turn_id, snapshot.file_path);
      this.database.query("UPDATE session_rewinds SET redone_at = ? WHERE id = ?").run(now, rewindId);
      return this.insertEvent("session.rewind_redone", sessionId, null, { rewindId }, now);
    })();
    this.eventSink?.(event);
    return event;
  }

  markTurnReverted(sessionId: string, turnId: string, files: string[]): { event: EventEnvelope; complete: boolean } {
    const result = this.database.transaction(() => {
      const now = new Date().toISOString();
      for (const file of files) {
        this.database.query(
          "UPDATE turn_snapshots SET reverted_at = ? WHERE turn_id = ? AND file_path = ? AND reverted_at IS NULL",
        ).run(now, turnId, file);
      }
      const remaining = this.database
        .query("SELECT COUNT(*) AS count FROM turn_snapshots WHERE turn_id = ? AND reverted_at IS NULL")
        .get(turnId) as { count: number };
      const complete = remaining.count === 0;
      if (complete) {
        this.database.query(
          "UPDATE turns SET reverted_at = ? WHERE id = ? AND session_id = ? AND status = 'completed'",
        ).run(now, turnId, sessionId);
      }
      // Undo can invalidate facts in a summary. Restore full context rather than
      // continue with a checkpoint that claims reverted changes still exist.
      this.database.query("UPDATE sessions SET checkpoint_id = NULL, context_start_message_id = NULL WHERE id = ? AND checkpoint_id IS NOT NULL").run(sessionId);
      const event = this.insertEvent("turn.reverted", sessionId, turnId, { files, complete }, now);
      return { event, complete };
    })();
    this.eventSink?.(result.event);
    return result;
  }

  trimModelContext(turnId: string, firstRetainedMessageId: number, droppedTurnIds: string[]): EventEnvelope {
    const event = this.database.transaction(() => {
      const turn = this.getTurnOrThrow(turnId);
      if (turn.status !== "running") throw new InvalidStateError(`Turn cannot trim model context from ${turn.status}`);
      const retained = this.database.query("SELECT session_id FROM model_messages WHERE id = ?")
        .get(firstRetainedMessageId) as { session_id: string } | null;
      if (retained?.session_id !== turn.sessionId) throw new InvalidStateError("Context cursor is outside the session");
      this.database.query("UPDATE sessions SET context_start_message_id = ? WHERE id = ?")
        .run(firstRetainedMessageId, turn.sessionId);
      return this.insertEvent("model.context_trimmed", turn.sessionId, turnId, {
        droppedTurnIds,
        firstRetainedMessageId,
      }, new Date().toISOString());
    })();
    this.eventSink?.(event);
    return event;
  }

  /// A turn carried on with another provider after its own dropped out.
  recordProviderSwitch(turnId: string, from: { provider: string; model: string }, to: { provider: string; model: string }, reason: string): EventEnvelope {
    const event = this.database.transaction(() => {
      const turn = this.getTurnOrThrow(turnId);
      if (turn.status !== "running") throw new InvalidStateError(`Turn cannot switch provider from ${turn.status}`);
      return this.insertEvent("model.provider_switched", turn.sessionId, turnId, { from, to, reason }, new Date().toISOString());
    })();
    this.eventSink?.(event);
    return event;
  }

  getSessionCheckpoint(sessionId: string): SessionCheckpoint | null {
    const row = this.database.query(`SELECT c.descriptor FROM session_checkpoints c
      JOIN sessions s ON s.checkpoint_id = c.id WHERE s.id = ?`).get(sessionId) as { descriptor: string } | null;
    if (!row) return null;
    const checkpoint = JSON.parse(row.descriptor) as SessionCheckpoint;
    // Older saved checkpoints predate the desktop's collapsed-history view.
    if (!checkpoint.firstRetainedTurnId) {
      const retained = this.database.query(`SELECT m.turn_id FROM model_messages m
        JOIN turns t ON t.id = m.turn_id WHERE m.id = ? AND t.session_id = ?`)
        .get(checkpoint.firstRetainedMessageId, sessionId) as { turn_id: string } | null;
      if (retained) checkpoint.firstRetainedTurnId = retained.turn_id;
    }
    return checkpoint;
  }

  modelContextVersion(sessionId: string): number {
    return (this.database.query(`SELECT COALESCE(MAX(id), 0) AS version FROM events WHERE session_id = ?
      AND type IN ('session.compacted', 'model.context_trimmed', 'turn.reverted')`).get(sessionId) as { version: number }).version;
  }

  completeCompaction(turnId: string, checkpoint: SessionCheckpoint, response: string, expectedVersion: number): void {
    const events = this.database.transaction(() => {
      const turn = this.getTurnOrThrow(turnId);
      if (turn.kind !== "compaction" || turn.status !== "running" || turn.sessionId !== checkpoint.sessionId || checkpoint.turnId !== turnId) {
        throw new InvalidStateError("Compaction is no longer active");
      }
      if (this.modelContextVersion(turn.sessionId) !== expectedVersion) throw new InvalidStateError("Session context changed during compaction; retry /compact");
      const retained = this.database.query(`SELECT m.session_id FROM model_messages m JOIN turns t ON t.id = m.turn_id
        WHERE m.id = ? AND t.status IN ('completed', 'failed', 'cancelled', 'interrupted') AND t.kind = 'chat' AND m.role = 'user'`).get(checkpoint.firstRetainedMessageId) as { session_id: string } | null;
      if (retained?.session_id !== turn.sessionId) throw new InvalidStateError("Compaction boundary is outside the session");
      this.database.query("INSERT INTO session_checkpoints(id, session_id, turn_id, descriptor) VALUES (?, ?, ?, ?)")
        .run(checkpoint.id, turn.sessionId, turnId, JSON.stringify(checkpoint));
      this.database.query("UPDATE sessions SET checkpoint_id = ?, context_start_message_id = ?, updated_at = ? WHERE id = ?")
        .run(checkpoint.id, checkpoint.firstRetainedMessageId, checkpoint.createdAt, turn.sessionId);
      this.appendModelMessage(turnId, { role: "user", content: turn.content });
      this.appendModelMessage(turnId, { role: "assistant", content: response });
      this.database.query("UPDATE turns SET response_text = ?, status = 'completed', completed_at = ? WHERE id = ?")
        .run(response, checkpoint.createdAt, turnId);
      return [
        this.insertEvent("message.delta", turn.sessionId, turnId, { delta: response }, checkpoint.createdAt),
        this.insertEvent("session.compacted", turn.sessionId, turnId, { checkpoint }, checkpoint.createdAt),
        this.insertEvent("message.completed", turn.sessionId, turnId, {}, checkpoint.createdAt),
        this.insertEvent("turn.completed", turn.sessionId, turnId, {}, checkpoint.createdAt),
      ];
    })();
    events.forEach((event) => this.eventSink?.(event));
  }

  createTurn(
    sessionId: string,
    content: string,
    permissionMode: PermissionMode = "deny",
    thinkingEnabled?: boolean,
    planOnly = false,
    kind: "chat" | "compaction" | "themefy" = "chat",
    attachments: TurnAttachment[] = [],
    fromDrive = false,
    fromRoutine?: string,
  ): { turn: Turn; event: EventEnvelope } {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const result = this.database.transaction(() => {
      this.getSessionOrThrow(sessionId);
      const active = this.database
        .query("SELECT COUNT(*) AS count FROM turns WHERE session_id = ? AND status IN ('queued', 'running')")
        .get(sessionId) as { count: number };
      if (active.count > 0) throw new InvalidStateError("Session already has an active turn");
      this.database
        .query(
          "INSERT INTO turns (id, session_id, content, response_text, status, created_at, permission_mode, thinking_enabled, plan_only, kind, attachments_json, from_drive, from_routine) VALUES (?, ?, ?, '', 'queued', ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .run(
          id,
          sessionId,
          content,
          now,
          permissionMode,
          thinkingEnabled === undefined ? null : thinkingEnabled ? 1 : 0,
          planOnly ? 1 : 0,
          kind,
          attachments.length ? JSON.stringify(attachments) : null,
          fromDrive ? 1 : 0,
          fromRoutine ?? null,
        );
      this.database.query("UPDATE sessions SET updated_at = ? WHERE id = ?").run(now, sessionId);
      const event = this.insertEvent("turn.created", sessionId, id, {
        content,
        ...(thinkingEnabled !== undefined ? { thinkingEnabled } : {}),
        ...(planOnly ? { planOnly: true } : {}),
        ...(kind !== "chat" ? { kind } : {}),
        ...(attachments.length ? { attachments } : {}),
        ...(fromDrive ? { fromDrive: true } : {}),
        ...(fromRoutine ? { fromRoutine } : {}),
      }, now);
      return { turn: this.getTurnOrThrow(id), event };
    })();
    this.eventSink?.(result.event);
    return result;
  }

  startTurn(turnId: string): EventEnvelope {
    const event = this.database.transaction(() => {
      const turn = this.getTurnOrThrow(turnId);
      if (turn.status !== "queued") throw new InvalidStateError(`Turn cannot start from ${turn.status}`);
      const now = new Date().toISOString();
      this.database.query("UPDATE turns SET status = 'running' WHERE id = ?").run(turnId);
      return this.insertEvent("agent.started", turn.sessionId, turnId, {}, now);
    })();
    this.eventSink?.(event);
    return event;
  }

  /// Turns whose last message is whole: what the model says next is a new
  /// message, and starts its own paragraph in the turn's text.
  private readonly proseEnded = new Set<string>();

  appendMessageDelta(turnId: string, delta: string): EventEnvelope {
    const event = this.database.transaction(() => {
      const turn = this.getTurnOrThrow(turnId);
      if (turn.status !== "running") throw new InvalidStateError(`Turn cannot receive output from ${turn.status}`);
      const now = new Date().toISOString();
      this.database
        .query("UPDATE turns SET response_text = response_text || ? WHERE id = ?")
        .run(this.proseEnded.delete(turnId) && turn.responseText ? `\n\n${delta}` : delta, turnId);
      return this.insertEvent("message.delta", turn.sessionId, turnId, { delta }, now);
    })();
    this.eventSink?.(event);
    return event;
  }

  appendReasoningDelta(turnId: string, delta: string): EventEnvelope {
    const event = this.database.transaction(() => {
      const turn = this.getTurnOrThrow(turnId);
      if (turn.status !== "running") throw new InvalidStateError(`Turn cannot receive reasoning from ${turn.status}`);
      return this.insertEvent("reasoning.delta", turn.sessionId, turnId, { delta }, new Date().toISOString());
    })();
    this.eventSink?.(event);
    return event;
  }

  /// Words the person sent while the turn worked reach the model as one user
  /// message between its steps; each keeps its own event so the window can
  /// put it on the guide where it landed (after `afterToolCallId`'s batch).
  steerTurn(turnId: string, steers: { id: string; text: string }[], afterToolCallId: string | null): { message: StoredModelMessage; events: EventEnvelope[] } {
    const result = this.database.transaction(() => {
      const turn = this.getTurnOrThrow(turnId);
      const message = this.appendModelMessage(turnId, { role: "user", content: steerContent(steers.map((steer) => steer.text)) });
      const now = new Date().toISOString();
      const events = steers.map((steer) => this.insertEvent("turn.steered", turn.sessionId, turnId, { steerId: steer.id, text: steer.text, afterToolCallId }, now));
      return { message, events };
    })();
    result.events.forEach((event) => this.eventSink?.(event));
    return result;
  }

  completeTurn(turnId: string): EventEnvelope[] {
    const events = this.database.transaction(() => {
      const turn = this.getTurnOrThrow(turnId);
      if (turn.status !== "running") throw new InvalidStateError(`Turn cannot complete from ${turn.status}`);
      const now = new Date().toISOString();
      this.database
        .query("UPDATE turns SET status = 'completed', completed_at = ? WHERE id = ?")
        .run(now, turnId);
      this.database.query("UPDATE sessions SET updated_at = ? WHERE id = ?").run(now, turn.sessionId);
      return [
        this.insertEvent("message.completed", turn.sessionId, turnId, {}, now),
        this.insertEvent("turn.completed", turn.sessionId, turnId, {}, now),
      ];
    })();
    events.forEach((event) => this.eventSink?.(event));
    return events;
  }

  cancelTurn(turnId: string): { turn: Turn; event: EventEnvelope } {
    const result = this.database.transaction(() => {
      const turn = this.getTurnOrThrow(turnId);
      if (turn.status !== "queued" && turn.status !== "running") {
        throw new InvalidStateError(`Turn cannot be cancelled from ${turn.status}`);
      }
      const now = new Date().toISOString();
      const toolCalls = this.database
        .query("SELECT * FROM tool_calls WHERE turn_id = ? AND status IN ('pending', 'running')")
        .all(turnId) as ToolCallRow[];
      const toolEvents = toolCalls.map((call) => {
        this.database
          .query(`
            UPDATE tool_calls
            SET status = 'cancelled', completed_at = ?,
                permission_status = CASE WHEN permission_status = 'pending' THEN 'cancelled' ELSE permission_status END
            WHERE id = ?
          `)
          .run(now, call.id);
        return this.insertEvent(
          "tool.call_cancelled",
          turn.sessionId,
          turnId,
          { toolCallId: call.id, name: call.name },
          now,
        );
      });
      const providerCalls = this.database
        .query("SELECT * FROM provider_calls WHERE turn_id = ? AND status = 'running'")
        .all(turnId) as ProviderCallRow[];
      const events = providerCalls.map((call) => {
        this.database
          .query("UPDATE provider_calls SET status = 'cancelled', completed_at = ? WHERE id = ?")
          .run(now, call.id);
        return this.insertEvent(
          "model.request_cancelled",
          turn.sessionId,
          turnId,
          { providerCallId: call.id },
          now,
        );
      });
      this.database
        .query("UPDATE turns SET status = 'cancelled', completed_at = ? WHERE id = ?")
        .run(now, turnId);
      const event = this.insertEvent("turn.cancelled", turn.sessionId, turnId, {}, now);
      return { turn: this.getTurnOrThrow(turnId), event, events: [...toolEvents, ...events, event] };
    })();
    this.cancelQuestions(turnId);
    result.events.forEach((event) => this.eventSink?.(event));
    return { turn: result.turn, event: result.event };
  }

  startProviderCall(
    turnId: string,
    provider: string,
    model: string,
    configuration?: {
      profile: string | null;
      thinkingEnabled: boolean | undefined;
      contextPlan?: ContextPlan;
    },
  ): { providerCallId: string; event: EventEnvelope } {
    const providerCallId = crypto.randomUUID();
    const result = this.database.transaction(() => {
      const turn = this.getTurnOrThrow(turnId);
      if (turn.status !== "running") {
        throw new InvalidStateError(`Provider call cannot start from ${turn.status}`);
      }
      const now = new Date().toISOString();
      this.database
        .query(
          "INSERT INTO provider_calls (id, turn_id, provider, model, status, started_at, context_plan_json) VALUES (?, ?, ?, ?, 'running', ?, ?)",
        )
        .run(providerCallId, turnId, provider, model, now, configuration?.contextPlan ? JSON.stringify(configuration.contextPlan) : null);
      const event = this.insertEvent(
        "model.request_started",
        turn.sessionId,
        turnId,
        {
          providerCallId,
          provider,
          model,
          ...(configuration ? {
            profile: configuration.profile,
            thinkingEnabled: configuration.thinkingEnabled ?? null,
            ...(configuration.contextPlan ? { contextPlan: configuration.contextPlan } : {}),
          } : {}),
        },
        now,
      );
      return { providerCallId, event };
    })();
    this.eventSink?.(result.event);
    return result;
  }

  recordProviderUsage(providerCallId: string, usage: TokenUsage): EventEnvelope {
    const event = this.database.transaction(() => {
      const call = this.getProviderCallOrThrow(providerCallId);
      if (call.status !== "running") {
        throw new InvalidStateError(`Provider call cannot receive usage from ${call.status}`);
      }
      const turn = this.getTurnOrThrow(call.turn_id);
      const now = new Date().toISOString();
      this.database
        .query(
          "UPDATE provider_calls SET input_tokens = ?, output_tokens = ?, total_tokens = ?, cached_input_tokens = ?, cache_write_tokens = ? WHERE id = ?",
        )
        .run(usage.inputTokens, usage.outputTokens, usage.totalTokens, usage.cachedInputTokens ?? null, usage.cacheWriteTokens ?? null, providerCallId);
      return this.insertEvent(
        "model.usage",
        turn.sessionId,
        turn.id,
        { providerCallId, ...usage },
        now,
      );
    })();
    this.eventSink?.(event);
    return event;
  }

  /// The cache meter's finding for a request (daemon cache-prefix.ts), kept
  /// with its call so a miss can be explained later.
  /// What the cache clock reads (apps/daemon/src/cache-clock.ts): recent
  /// requests to one model that have a cache meter record and a cache count.
  cacheSamples(provider: string, model: string, sinceIso: string, limit = 500): { inputTokens: number; cachedTokens: number; prefix: PrefixReport }[] {
    const rows = this.database.query(`SELECT input_tokens, cached_input_tokens, prefix_json FROM provider_calls
      WHERE provider = ? AND model = ? AND status = 'completed' AND started_at >= ? AND prefix_json IS NOT NULL AND input_tokens > 0 AND cached_input_tokens IS NOT NULL
      ORDER BY started_at DESC LIMIT ?`).all(provider, model, sinceIso, limit) as { input_tokens: number; cached_input_tokens: number; prefix_json: string }[];
    return rows.flatMap((row) => { try { return [{ inputTokens: row.input_tokens, cachedTokens: row.cached_input_tokens, prefix: JSON.parse(row.prefix_json) as PrefixReport }]; } catch { return []; } });
  }

  /// A chat's own model requests, oldest first, for its cache line
  /// (apps/daemon/src/cache-line.ts). Compaction's requests are not the chat's.
  chatCacheCalls(sessionId: string): { provider: string; model: string; startedAt: string; completedAt: string | null; inputTokens: number; cachedTokens: number | null; prefix: PrefixReport | null }[] {
    const rows = this.database.query(`SELECT c.provider, c.model, c.started_at, c.completed_at, c.input_tokens, c.cached_input_tokens, c.prefix_json
      FROM provider_calls c JOIN turns t ON t.id = c.turn_id
      WHERE t.session_id = ? AND t.kind = 'chat' AND c.status = 'completed' AND c.input_tokens > 0
      ORDER BY c.started_at, c.rowid`).all(sessionId) as { provider: string; model: string; started_at: string; completed_at: string | null; input_tokens: number; cached_input_tokens: number | null; prefix_json: string | null }[];
    return rows.map((row) => {
      let prefix: PrefixReport | null = null;
      try { prefix = row.prefix_json ? JSON.parse(row.prefix_json) as PrefixReport : null; } catch { /* an unreadable record is no record */ }
      return { provider: row.provider, model: row.model, startedAt: row.started_at, completedAt: row.completed_at, inputTokens: row.input_tokens, cachedTokens: row.cached_input_tokens, prefix };
    });
  }

  recordProviderPrefix(providerCallId: string, prefix: PrefixReport): void {
    this.database.query("UPDATE provider_calls SET prefix_json = ? WHERE id = ?").run(JSON.stringify(prefix), providerCallId);
  }

  recordProviderMetrics(
    providerCallId: string,
    metrics: ProviderMetrics,
  ): EventEnvelope {
    const event = this.database.transaction(() => {
      const call = this.getProviderCallOrThrow(providerCallId);
      if (call.status !== "running") {
        throw new InvalidStateError(`Provider call cannot receive metrics from ${call.status}`);
      }
      const turn = this.getTurnOrThrow(call.turn_id);
      const now = new Date().toISOString();
      this.database.query(
        "UPDATE provider_calls SET queue_duration_ms = ?, duration_ms = ?, time_to_first_token_ms = ? WHERE id = ?",
      ).run(metrics.queueDurationMs, metrics.durationMs, metrics.timeToFirstTokenMs, providerCallId);
      return this.insertEvent("model.metrics", turn.sessionId, turn.id, { providerCallId, ...metrics }, now);
    })();
    this.eventSink?.(event);
    return event;
  }

  settleProviderCall(
    providerCallId: string,
    outcome: "completed" | "cancelled" | "failed",
    message?: string,
    finishReason?: string,
  ): EventEnvelope {
    const event = this.database.transaction(() => {
      const call = this.getProviderCallOrThrow(providerCallId);
      if (call.status !== "running") {
        throw new InvalidStateError(`Provider call cannot settle from ${call.status}`);
      }
      const turn = this.getTurnOrThrow(call.turn_id);
      const now = new Date().toISOString();
      this.database
        .query("UPDATE provider_calls SET status = ?, completed_at = ?, error_message = ?, finish_reason = ? WHERE id = ?")
        .run(outcome, now, message ?? null, finishReason ?? null, providerCallId);
      const type = outcome === "completed"
        ? "model.request_completed"
        : outcome === "cancelled"
          ? "model.request_cancelled"
          : "model.request_failed";
      return this.insertEvent(
        type,
        turn.sessionId,
        turn.id,
        { providerCallId, ...(message ? { message } : {}), ...(finishReason !== undefined ? { finishReason } : {}) },
        now,
      );
    })();
    this.eventSink?.(event);
    return event;
  }

  appendToolDraft(turnId: string, draftId: string, name: string, delta: string): void {
    const turn = this.getTurnOrThrow(turnId);
    if (turn.status !== "running") throw new InvalidStateError("Tool draft requires a running turn");
    const event = this.insertEvent("tool.call_draft", turn.sessionId, turnId, { draftId, name, delta }, new Date().toISOString());
    this.eventSink?.(event);
  }

  /// A running tool's live progress: a status line (`text`, such as what a
  /// sub-agent is reading) and/or a slice of its `thinking`. History replays
  /// these into the sub-agent's trace.
  /// A step line (`text`) or, once at the end, what a sub-agent found (`report`).
  /// Why Auto gave a sub-agent to the agent tool it runs on (`why`).
  /// A commit or merge step's tree (`repo`): git before and after it.
  /// A hand-off's change card, once its agent is done (`handoff`).
  /// A race's card, each time it changes (`race`).
  appendToolProgress(turnId: string, toolCallId: string, update: { text?: string; report?: string; why?: string; repo?: import("@demesne/protocol").RepoFlow; lessons?: import("@demesne/protocol").LessonBack[]; handoff?: import("@demesne/protocol").HandoffCard; race?: import("@demesne/protocol").RaceCard; research?: import("@demesne/protocol").ResearchState; asked?: string; crew?: "working" | "reported" | "stopped" }): void {
    const turn = this.getTurnOrThrow(turnId);
    if (turn.status !== "running") return;
    const event = this.insertEvent("tool.call_progress", turn.sessionId, turnId, { toolCallId,
      ...(update.text !== undefined ? { text: update.text.slice(0, 500) } : {}),
      ...(update.report ? { report: update.report.slice(0, 4000) } : {}),
      ...(update.why ? { why: update.why.slice(0, 300) } : {}),
      ...(update.repo ? { repo: update.repo } : {}),
      ...(update.lessons?.length ? { lessons: update.lessons.slice(0, 3).map((one) => ({ text: one.text.slice(0, 300), after: one.after.slice(0, 100), day: one.day.slice(0, 10) })) } : {}),
      ...(update.handoff ? { handoff: update.handoff } : {}),
      ...(update.race ? { race: update.race } : {}),
      ...(update.research ? { research: update.research } : {}),
      ...(update.asked ? { asked: update.asked.slice(0, 1000) } : {}),
      ...(update.crew ? { crew: update.crew } : {}) }, new Date().toISOString());
    this.eventSink?.(event);
  }

  recordToolCall(
    turnId: string,
    providerCallId: string,
    providerToolCallId: string,
    name: string,
    argumentsJson: string,
    draftId?: string,
  ): { toolCallId: string; event: EventEnvelope } {
    const toolCallId = crypto.randomUUID();
    const result = this.database.transaction(() => {
      const turn = this.getTurnOrThrow(turnId);
      const now = new Date().toISOString();
      this.database.query(`
        INSERT INTO tool_calls (
          id, turn_id, provider_call_id, provider_tool_call_id, name, arguments_json,
          status, permission_status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'pending', 'not_required', ?)
      `).run(toolCallId, turnId, providerCallId, providerToolCallId, name, argumentsJson, now);
      const event = this.insertEvent(
        "tool.call_requested",
        turn.sessionId,
        turnId,
        { toolCallId, providerToolCallId, providerCallId, name, arguments: argumentsJson, ...(draftId ? { draftId } : {}) },
        now,
      );
      return { toolCallId, event };
    })();
    this.eventSink?.(result.event);
    return result;
  }

  requestToolPermission(
    toolCallId: string,
    kind: "write" | "execute",
    summary: string,
    extra: Record<string, unknown> = {},
  ): { permissionId: string; event: EventEnvelope } {
    const permissionId = crypto.randomUUID();
    const result = this.database.transaction(() => {
      const call = this.getToolCallOrThrow(toolCallId);
      const turn = this.getTurnOrThrow(call.turn_id);
      if (call.status !== "pending") throw new InvalidStateError("Tool call is not pending");
      const now = new Date().toISOString();
      this.database
        .query("UPDATE tool_calls SET permission_id = ?, permission_status = 'pending' WHERE id = ?")
        .run(permissionId, toolCallId);
      // The row can say how often this exact thing was already allowed.
      const rule = extra.overlap ? null : derivePersistedRule(call.name, call.arguments_json);
      const allowedBefore = rule ? this.allowedBefore(turn.sessionId, rule) : 0;
      const event = this.insertEvent(
        "permission.requested",
        turn.sessionId,
        turn.id,
        { ...extra, permissionId, toolCallId, kind, summary, name: call.name, arguments: call.arguments_json, rule, allowedBefore },
        now,
      );
      return { permissionId, event };
    })();
    this.eventSink?.(result.event);
    return result;
  }

  /// How many times in a row the same rule was allowed once in this
  /// session's project. A deny or an Always ends the run, so the count is
  /// the habit since you last said otherwise.
  allowedBefore(sessionId: string, rule: string): number {
    const rows = this.database.query(`
      SELECT e.type, e.payload FROM events e
      WHERE e.workspace_id IS NOT NULL AND e.workspace_id = (SELECT workspace_id FROM sessions WHERE id = ?)
        AND e.type IN ('permission.requested', 'permission.resolved')
      ORDER BY e.id DESC LIMIT 4000
    `).all(sessionId) as { type: string; payload: string }[];
    const rules = new Map<string, string>();
    for (const row of rows) {
      const payload = JSON.parse(row.payload) as { permissionId?: string; rule?: string | null; overlap?: unknown };
      if (row.type === "permission.requested" && payload.permissionId && payload.rule && !payload.overlap) rules.set(payload.permissionId, payload.rule);
    }
    let count = 0;
    // Newest first: requested rows come after their resolution in this order.
    for (const row of rows) {
      if (row.type !== "permission.resolved") continue;
      const payload = JSON.parse(row.payload) as { permissionId?: string; decision?: string };
      if (!payload.permissionId || rules.get(payload.permissionId) !== rule) continue;
      if (payload.decision === "allow_once") count++;
      else break;
    }
    return count;
  }

  /// How often this project asked for approval this week and the week before.
  permissionAsks(workspaceRoot: string): { thisWeek: number; lastWeek: number } {
    const week = 7 * 24 * 60 * 60_000, now = Date.now();
    const count = (from: number, to: number) => (this.database.query(`
      SELECT COUNT(*) AS n FROM events e JOIN workspaces w ON w.id = e.workspace_id
      WHERE w.root = ? AND e.type = 'permission.requested' AND e.occurred_at >= ? AND e.occurred_at < ?
    `).get(workspaceRoot, new Date(from).toISOString(), new Date(to).toISOString()) as { n: number }).n;
    return { thisWeek: count(now - week, now + 60_000), lastWeek: count(now - 2 * week, now - week) };
  }

  /// The row survives a window or daemon restart. Register the live waiter
  /// before publishing, so even an immediate answer cannot race registration.
  requestQuestions(toolCallId: string, questions: UserQuestion[], mode: QuestionMode = "clarification", publish = true, open = false): { questionId: string; event: EventEnvelope } {
    const questionId = crypto.randomUUID();
    const event = this.database.transaction(() => {
      const call = this.getToolCallOrThrow(toolCallId);
      const turn = this.getTurnOrThrow(call.turn_id);
      const pending=this.userQuestions.list(turn.sessionId).filter(q=>q.turnId===turn.id);
      if(pending.some(q=>q.mode==="interview") || mode==="interview" && pending.length)
        throw new InvalidStateError("Answer the current interview question before asking another");
      const state = this.userQuestions.create(questionId,turn.sessionId,turn.id,toolCallId,questions,mode,open);
      return this.insertEvent("question.requested", turn.sessionId, turn.id, { questionId, toolCallId, questions, state }, new Date().toISOString());
    })();
    if (publish) this.eventSink?.(event);
    return { questionId, event };
  }

  publishEvent(event: EventEnvelope): void { this.eventSink?.(event); }

  updateQuestion(questionId: string, action: QuestionActionRequest): QuestionState {
    const result=this.database.transaction(()=>{
      const state=this.userQuestions.change(questionId,action);
      const event=action.action === "draft" ? null : this.insertEvent(action.action === "cancel" ? "question.cancelled" : "question.updated",state.sessionId,state.turnId,
        {questionId,state},new Date().toISOString());
      return{state,event};
    })();
    if(result.event)this.eventSink?.(result.event);
    return result.state;
  }
  pauseQuestions(turnId: string): void {
    for (const state of this.userQuestions.pauseTurn(turnId)) {
      const event=this.insertEvent("question.updated",state.sessionId,turnId,{questionId:state.id,state},new Date().toISOString());
      this.eventSink?.(event);
    }
  }
  cancelQuestions(turnId: string): void {
    const turn=this.getTurn(turnId);
    if (!turn) return;
    for (const state of this.userQuestions.list(turn.sessionId).filter(q=>q.turnId===turnId))
      this.updateQuestion(state.id,{action:"cancel",revision:state.revision});
  }

  resolveQuestions(questionId: string, toolCallId: string, answers: UserAnswer[]): EventEnvelope | null {
    const current=this.userQuestions.get(questionId);
    if (current?.status === "answered") return null;
    const event = this.database.transaction(() => {
      const call = this.getToolCallOrThrow(toolCallId);
      const turn = this.getTurnOrThrow(call.turn_id);
      this.userQuestions.finish(questionId,answers);
      return this.insertEvent("question.resolved", turn.sessionId, turn.id, { questionId, toolCallId, answers }, new Date().toISOString());
    })();
    this.eventSink?.(event);
    return event;
  }

  resolveToolPermission(permissionId: string, decision: PermissionDecision): EventEnvelope {
    const event = this.database.transaction(() => {
      const call = this.database
        .query("SELECT * FROM tool_calls WHERE permission_id = ?")
        .get(permissionId) as ToolCallRow | null;
      if (!call) throw new NotFoundError(`Permission not found: ${permissionId}`);
      if (call.permission_status !== "pending") throw new InvalidStateError("Permission is no longer pending");
      const turn = this.getTurnOrThrow(call.turn_id);
      const now = new Date().toISOString();
      this.database
        .query("UPDATE tool_calls SET permission_status = ? WHERE id = ?")
        .run(decision === "deny" ? "denied" : "allowed", call.id);
      return this.insertEvent(
        "permission.resolved",
        turn.sessionId,
        turn.id,
        { permissionId, toolCallId: call.id, decision },
        now,
      );
    })();
    this.eventSink?.(event);
    return event;
  }

  startToolCall(toolCallId: string): EventEnvelope {
    const event = this.database.transaction(() => {
      const call = this.getToolCallOrThrow(toolCallId);
      const turn = this.getTurnOrThrow(call.turn_id);
      if (call.status !== "pending") throw new InvalidStateError("Tool call is not pending");
      if (call.permission_status !== "not_required" && call.permission_status !== "allowed") {
        throw new InvalidStateError("Tool call permission is not allowed");
      }
      const now = new Date().toISOString();
      this.database.query("UPDATE tool_calls SET status = 'running', started_at = ? WHERE id = ?")
        .run(now, toolCallId);
      return this.insertEvent("tool.call_started", turn.sessionId, turn.id, {
        toolCallId,
        name: call.name,
      }, now);
    })();
    this.eventSink?.(event);
    return event;
  }

  settleToolCall(
    toolCallId: string,
    outcome: "completed" | "failed" | "denied",
    resultText: string,
    changes?: ToolFileChange[],
  ): EventEnvelope {
    const event = this.database.transaction(() => {
      const call = this.getToolCallOrThrow(toolCallId);
      const turn = this.getTurnOrThrow(call.turn_id);
      if (call.status !== "pending" && call.status !== "running") {
        throw new InvalidStateError(`Tool call cannot settle from ${call.status}`);
      }
      const now = new Date().toISOString();
      this.database.query(`
        UPDATE tool_calls
        SET status = ?, result_text = ?, error_message = ?, completed_at = ?
        WHERE id = ?
      `).run(outcome, resultText, outcome === "failed" ? resultText : null, now, toolCallId);
      const opened = outcome === "completed" ? openedPullRequest(call.name, call.arguments_json, resultText) : null;
      if (opened) this.database.query("UPDATE sessions SET pr_url = ? WHERE id = ?").run(opened, turn.sessionId);
      const type = outcome === "completed"
        ? "tool.call_completed"
        : outcome === "denied"
          ? "tool.call_denied"
          : "tool.call_failed";
      return this.insertEvent(type, turn.sessionId, turn.id, {
        toolCallId,
        name: call.name,
        outputBytes: Buffer.byteLength(resultText),
        ...toolResultMetadata(call.name, resultText),
        ...(changes?.length ? { changes } : {}),
        ...(outcome !== "completed" ? { message: resultText } : {}),
      }, now);
    })();
    this.eventSink?.(event);
    return event;
  }

  failTurn(turnId: string, message: string): EventEnvelope {
    const event = this.database.transaction(() => {
      const turn = this.getTurnOrThrow(turnId);
      if (turn.status !== "queued" && turn.status !== "running") {
        throw new InvalidStateError(`Turn cannot fail from ${turn.status}`);
      }
      const now = new Date().toISOString();
      this.database
        .query("UPDATE turns SET status = 'failed', completed_at = ? WHERE id = ?")
        .run(now, turnId);
      return this.insertEvent("turn.failed", turn.sessionId, turnId, { message }, now);
    })();
    this.eventSink?.(event);
    return event;
  }

  interruptTurn(turnId: string, message: string): EventEnvelope {
    const event = this.database.transaction(() => {
      const turn = this.getTurnOrThrow(turnId);
      if (turn.status !== "running") throw new InvalidStateError(`Turn cannot stop from ${turn.status}`);
      const now = new Date().toISOString();
      this.database.query("UPDATE turns SET status = 'interrupted', completed_at = ? WHERE id = ?").run(now, turnId);
      this.database.query("UPDATE sessions SET updated_at = ? WHERE id = ?").run(now, turn.sessionId);
      return this.insertEvent("turn.interrupted", turn.sessionId, turnId, { message, reason: "turn_budget" }, now);
    })();
    this.eventSink?.(event);
    return event;
  }

  saveCommand(command: CommandRecord): void {
    const turn=this.getTurnOrThrow(command.turnId);
    if(turn.sessionId!==command.sessionId)throw new InvalidStateError("Command session does not match its turn");
    this.database.query("INSERT INTO command_runs (id, session_id, turn_id, created_at, data_json) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data_json=excluded.data_json")
      .run(command.id,command.sessionId,command.turnId,command.startedAt,JSON.stringify(command));
    const event=this.insertEvent("command.changed",command.sessionId,command.turnId,{id:command.id,status:command.status},new Date().toISOString());
    this.eventSink?.(event);
  }
  /// The chat's queued or running turns.
  activeTurnIds(sessionId: string): string[] {
    return (this.database.query("SELECT id FROM turns WHERE session_id = ? AND status IN ('queued', 'running')").all(sessionId) as { id: string }[]).map((row) => row.id);
  }

  commandsForSession(sessionId: string): CommandRecord[] {
    this.requireSession(sessionId);
    return (this.database.query("SELECT data_json FROM command_runs WHERE session_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 200").all(sessionId) as {data_json:string}[]).map(row=>JSON.parse(row.data_json));
  }
  reviewEvents(sessionId: string, turnId?: string): EventEnvelope[] {
    this.requireSession(sessionId);
    return (this.database.query("SELECT * FROM events WHERE session_id = ? AND (? IS NULL OR turn_id = ?) AND type IN ('tool.call_completed','turn.reverted','session.rewound','session.rewind_redone') ORDER BY id LIMIT 10001")
      .all(sessionId,turnId??null,turnId??null) as EventRow[]).map(mapEvent);
  }

  /// Source previews are authorized by completed tool records, never by a
  /// filename invented in model prose or supplied in a download URL.
  completedFileReads(sessionId: string, turnId: string) {
    const turn = this.getTurn(turnId);
    if (!turn || turn.sessionId !== sessionId) throw new NotFoundError("Turn not found in session");
    return this.database.query(`SELECT id, name, arguments_json AS argumentsJson, result_text AS resultText
      FROM tool_calls WHERE turn_id = ? AND status = 'completed'
      AND name IN ('read_file', 'read_files', 'personal_files') ORDER BY rowid LIMIT 256`)
      .all(turnId) as { id: string; name: string; argumentsJson: string; resultText: string | null }[];
  }

  /// What one finished tool call gave back, whole, for the step that opens in
  /// the chat. The turn must be the call's own.
  toolCallResult(turnId: string, toolCallId: string): string {
    const row = this.database.query("SELECT result_text AS text FROM tool_calls WHERE id = ? AND turn_id = ?").get(toolCallId, turnId) as { text: string | null } | null;
    if (!row) throw new NotFoundError("Tool call not found in turn");
    return row.text ?? "";
  }

  eventsAfter(sessionId: string, afterEventId: number, limit = 100): EventEnvelope[] {
    this.requireSession(sessionId);
    const boundedLimit = Math.max(1, Math.min(limit, 500));
    const rows = this.database
      .query("SELECT * FROM events WHERE session_id = ? AND id > ? ORDER BY id LIMIT ?")
      .all(sessionId, afterEventId, boundedLimit) as EventRow[];
    return rows.map(row => this.projectArtifactEvent(row));
  }

  /// Bounded bulk reads for saved history, pinned to a snapshot cursor even
  /// while a new turn is appending events. Avoid loading all turns per batch.
  eventsBetween(sessionId: string, afterEventId: number, throughEventId: number, limit = 20_000): EventEnvelope[] {
    this.requireSession(sessionId);
    const rows = this.database.query("SELECT * FROM events WHERE session_id = ? AND id > ? AND id <= ? ORDER BY id LIMIT ?")
      .all(sessionId, afterEventId, throughEventId, Math.max(1, Math.min(limit, 20_000))) as EventRow[];
    return rows.map(row => this.projectArtifactEvent(row));
  }

  // Older Foundry saves kept their result in tool_calls but omitted the
  // artifact identity from the event. Enrich replay without rewriting history.
  private projectArtifactEvent(row: EventRow): EventEnvelope {
    const event = mapEvent(row);
    if (event.type !== "tool.call_completed" || event.payload.name !== "foundry_save" || typeof event.payload.message === "string") return event;
    const saved = this.database.query("SELECT result_text FROM tool_calls WHERE id = ? AND turn_id = ? AND name = 'foundry_save' AND status = 'completed'")
      .get(String(event.payload.toolCallId ?? ""), event.turnId ?? "") as { result_text: string | null } | null;
    if (saved?.result_text) Object.assign(event.payload, toolResultMetadata("foundry_save", saved.result_text));
    return event;
  }

  private requireSession(id: string): void {
    if (!this.database.query("SELECT 1 FROM sessions WHERE id = ?").get(id)) throw new NotFoundError(`Session not found: ${id}`);
  }

  private getSessionOrThrow(id: string): Session {
    const session = this.getSession(id);
    if (!session) throw new NotFoundError(`Session not found: ${id}`);
    return session;
  }

  private getTurnOrThrow(id: string): Turn {
    const turn = this.getTurn(id);
    if (!turn) throw new NotFoundError(`Turn not found: ${id}`);
    return turn;
  }

  private getProviderCallOrThrow(id: string): ProviderCallRow {
    const row = this.database.query("SELECT * FROM provider_calls WHERE id = ?").get(id) as ProviderCallRow | null;
    if (!row) throw new NotFoundError(`Provider call not found: ${id}`);
    return row;
  }

  private getToolCallOrThrow(id: string): ToolCallRow {
    const row = this.database.query("SELECT * FROM tool_calls WHERE id = ?").get(id) as ToolCallRow | null;
    if (!row) throw new NotFoundError(`Tool call not found: ${id}`);
    return row;
  }

  private insertEvent(
    type: EventType,
    sessionId: string,
    turnId: string | null,
    payload: Record<string, unknown>,
    occurredAt: string,
  ): EventEnvelope {
    const workspace = this.database
      .query("SELECT workspace_id FROM sessions WHERE id = ?")
      .get(sessionId) as { workspace_id: string | null } | null;
    const result = this.database
      .query(
        "INSERT INTO events (type, occurred_at, workspace_id, session_id, turn_id, payload) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(type, occurredAt, workspace?.workspace_id ?? null, sessionId, turnId, JSON.stringify(payload));
    return {
      schemaVersion: PROTOCOL_VERSION,
      eventId: Number(result.lastInsertRowid),
      type,
      occurredAt,
      workspaceId: workspace?.workspace_id ?? null,
      sessionId,
      turnId,
      agentRunId: null,
      payload,
    };
  }

  private migrate(): void {
    this.database.run(`
      CREATE TABLE IF NOT EXISTS workspaces (
        id TEXT PRIMARY KEY,
        root TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        workspace_id TEXT REFERENCES workspaces(id),
        context_start_message_id INTEGER
      );
      CREATE TABLE IF NOT EXISTS turns (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        response_text TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        completed_at TEXT,
        permission_mode TEXT NOT NULL DEFAULT 'deny',
        thinking_enabled INTEGER
      );
      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        occurred_at TEXT NOT NULL,
        workspace_id TEXT,
        session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        turn_id TEXT REFERENCES turns(id) ON DELETE CASCADE,
        agent_run_id TEXT,
        payload TEXT NOT NULL
      );
    `);
    const turnsSchema = this.database
      .query("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'turns'")
      .get() as { sql: string } | null;
    if (turnsSchema?.sql.toUpperCase().includes("CHECK")) this.rebuildLegacyTurnTables();
    if (!this.hasColumn("sessions", "workspace_id")) {
      this.database.run("ALTER TABLE sessions ADD COLUMN workspace_id TEXT REFERENCES workspaces(id)");
    }
    if (!this.hasColumn("sessions", "context_start_message_id")) {
      this.database.run("ALTER TABLE sessions ADD COLUMN context_start_message_id INTEGER");
    }
    if (!this.hasColumn("turns", "permission_mode")) {
      this.database.run("ALTER TABLE turns ADD COLUMN permission_mode TEXT NOT NULL DEFAULT 'deny'");
    }
    if (!this.hasColumn("turns", "thinking_enabled")) {
      this.database.run("ALTER TABLE turns ADD COLUMN thinking_enabled INTEGER");
    }
    if (!this.hasColumn("turns", "reverted_at")) {
      this.database.run("ALTER TABLE turns ADD COLUMN reverted_at TEXT");
    }
    if (!this.hasColumn("turns", "attachments_json")) {
      this.database.run("ALTER TABLE turns ADD COLUMN attachments_json TEXT");
    }
    if (!this.hasColumn("turns", "plan_only")) {
      this.database.run("ALTER TABLE turns ADD COLUMN plan_only INTEGER NOT NULL DEFAULT 0");
    }
    if (!this.hasColumn("turns", "kind")) this.database.run("ALTER TABLE turns ADD COLUMN kind TEXT NOT NULL DEFAULT 'chat'");
    if (!this.hasColumn("turns", "from_drive")) this.database.run("ALTER TABLE turns ADD COLUMN from_drive INTEGER NOT NULL DEFAULT 0");
    if (!this.hasColumn("turns", "from_routine")) this.database.run("ALTER TABLE turns ADD COLUMN from_routine TEXT");
    if (!this.hasColumn("sessions", "checkpoint_id")) this.database.run("ALTER TABLE sessions ADD COLUMN checkpoint_id TEXT");
    this.database.run(`CREATE TABLE IF NOT EXISTS session_rewinds (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      turn_id TEXT NOT NULL,
      tool_call_id TEXT,
      cut_event_id INTEGER NOT NULL,
      until_event_id INTEGER NOT NULL,
      cut_message_id INTEGER NOT NULL,
      until_message_id INTEGER NOT NULL,
      files_json TEXT NOT NULL,
      snapshots_json TEXT NOT NULL,
      commands INTEGER NOT NULL DEFAULT 0,
      event_id INTEGER,
      created_at TEXT NOT NULL,
      redone_at TEXT
    ); CREATE INDEX IF NOT EXISTS session_rewinds_session ON session_rewinds(session_id);`);
    // Ask again: answers to one message that share one spot; chosen = 1 is the one the model reads.
    this.database.run(`CREATE TABLE IF NOT EXISTS turn_versions (
      turn_id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL,
      session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      chosen INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    ); CREATE INDEX IF NOT EXISTS turn_versions_session ON turn_versions(session_id);`);
    this.database.run(`CREATE TABLE IF NOT EXISTS session_checkpoints (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      turn_id TEXT NOT NULL UNIQUE REFERENCES turns(id) ON DELETE CASCADE,
      descriptor TEXT NOT NULL
    ); CREATE INDEX IF NOT EXISTS session_checkpoints_session ON session_checkpoints(session_id);`);
    this.database.run(`
      CREATE TABLE IF NOT EXISTS provider_calls (
        id TEXT PRIMARY KEY,
        turn_id TEXT NOT NULL REFERENCES turns(id) ON DELETE CASCADE,
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        status TEXT NOT NULL,
        started_at TEXT NOT NULL,
        completed_at TEXT,
        input_tokens INTEGER,
        output_tokens INTEGER,
        total_tokens INTEGER,
        cached_input_tokens INTEGER,
        cache_write_tokens INTEGER,
        prefix_json TEXT,
        queue_duration_ms INTEGER,
        duration_ms INTEGER,
        time_to_first_token_ms INTEGER,
        context_plan_json TEXT,
        error_message TEXT
      );
      CREATE TABLE IF NOT EXISTS model_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        turn_id TEXT NOT NULL REFERENCES turns(id) ON DELETE CASCADE,
        role TEXT NOT NULL,
        content TEXT,
        tool_call_id TEXT,
        tool_calls_json TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS turn_snapshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        turn_id TEXT NOT NULL REFERENCES turns(id) ON DELETE CASCADE,
        file_path TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('file', 'absent')),
        content BLOB,
        post_kind TEXT CHECK (post_kind IN ('file', 'absent')),
        post_hash TEXT,
        UNIQUE (turn_id, file_path)
      );
      CREATE TABLE IF NOT EXISTS tool_calls (
        id TEXT PRIMARY KEY,
        turn_id TEXT NOT NULL REFERENCES turns(id) ON DELETE CASCADE,
        provider_call_id TEXT NOT NULL REFERENCES provider_calls(id) ON DELETE CASCADE,
        provider_tool_call_id TEXT NOT NULL,
        name TEXT NOT NULL,
        arguments_json TEXT NOT NULL,
        status TEXT NOT NULL,
        permission_id TEXT UNIQUE,
        permission_status TEXT NOT NULL,
        result_text TEXT,
        error_message TEXT,
        created_at TEXT NOT NULL,
        started_at TEXT,
        completed_at TEXT
      );
      CREATE INDEX IF NOT EXISTS events_session_cursor ON events(session_id, id);
      CREATE INDEX IF NOT EXISTS turns_session_created ON turns(session_id, created_at);
      CREATE INDEX IF NOT EXISTS provider_calls_turn ON provider_calls(turn_id, started_at);
      CREATE INDEX IF NOT EXISTS tool_calls_turn ON tool_calls(turn_id, created_at);
      CREATE INDEX IF NOT EXISTS model_messages_session ON model_messages(session_id, id);
    `);
    if (!this.hasColumn("model_messages", "responses_json")) {
      this.database.run("ALTER TABLE model_messages ADD COLUMN responses_json TEXT");
    }
    if (!this.hasColumn("model_messages", "notes_json")) {
      this.database.run("ALTER TABLE model_messages ADD COLUMN notes_json TEXT");
    }
    if (!this.hasColumn("model_messages", "image_artifact_ids_json")) {
      this.database.run("ALTER TABLE model_messages ADD COLUMN image_artifact_ids_json TEXT");
    }
    if (!this.hasColumn("provider_calls", "cached_input_tokens")) {
      this.database.run("ALTER TABLE provider_calls ADD COLUMN cached_input_tokens INTEGER");
    }
    if (!this.hasColumn("provider_calls", "cache_write_tokens")) {
      this.database.run("ALTER TABLE provider_calls ADD COLUMN cache_write_tokens INTEGER");
    }
    if (!this.hasColumn("provider_calls", "prefix_json")) {
      this.database.run("ALTER TABLE provider_calls ADD COLUMN prefix_json TEXT");
    }
    if (!this.hasColumn("provider_calls", "duration_ms")) {
      this.database.run("ALTER TABLE provider_calls ADD COLUMN duration_ms INTEGER");
    }
    if (!this.hasColumn("provider_calls", "queue_duration_ms")) {
      this.database.run("ALTER TABLE provider_calls ADD COLUMN queue_duration_ms INTEGER");
    }
    if (!this.hasColumn("provider_calls", "time_to_first_token_ms")) {
      this.database.run("ALTER TABLE provider_calls ADD COLUMN time_to_first_token_ms INTEGER");
    }
    if (!this.hasColumn("provider_calls", "context_plan_json")) {
      this.database.run("ALTER TABLE provider_calls ADD COLUMN context_plan_json TEXT");
    }
    if (!this.hasColumn("provider_calls", "finish_reason")) {
      this.database.run("ALTER TABLE provider_calls ADD COLUMN finish_reason TEXT");
    }
    if (!this.hasColumn("turn_snapshots", "post_kind")) {
      this.database.run("ALTER TABLE turn_snapshots ADD COLUMN post_kind TEXT CHECK (post_kind IN ('file', 'absent'))");
    }
    if (!this.hasColumn("turn_snapshots", "post_hash")) {
      this.database.run("ALTER TABLE turn_snapshots ADD COLUMN post_hash TEXT");
    }
    if (!this.hasColumn("turn_snapshots", "reverted_at")) {
      this.database.run("ALTER TABLE turn_snapshots ADD COLUMN reverted_at TEXT");
    }
    if (!this.hasColumn("sessions", "archived_at")) {
      this.database.run("ALTER TABLE sessions ADD COLUMN archived_at TEXT");
    }
    if (!this.hasColumn("sessions", "pinned_at")) {
      this.database.run("ALTER TABLE sessions ADD COLUMN pinned_at TEXT");
    }
    if (!this.hasColumn("sessions", "back_at")) {
      this.database.run("ALTER TABLE sessions ADD COLUMN back_at TEXT");
    }
    if (!this.hasColumn("sessions", "pr_url")) {
      this.database.run("ALTER TABLE sessions ADD COLUMN pr_url TEXT");
      // Chats that opened a pull request before rows kept them.
      const opened = this.database.query(`
        SELECT turns.session_id AS session_id, tool_calls.name AS name, tool_calls.arguments_json AS arguments_json, tool_calls.result_text AS result_text
        FROM tool_calls JOIN turns ON turns.id = tool_calls.turn_id
        WHERE tool_calls.status = 'completed' AND tool_calls.result_text LIKE '%github.com/%/pull/%'
        ORDER BY tool_calls.created_at
      `).all() as Array<{ session_id: string; name: string; arguments_json: string; result_text: string }>;
      for (const call of opened) {
        const url = openedPullRequest(call.name, call.arguments_json, call.result_text);
        if (url) this.database.query("UPDATE sessions SET pr_url = ? WHERE id = ?").run(url, call.session_id);
      }
    }
    if (!this.hasColumn("sessions", "preferred_model")) {
      this.database.run("ALTER TABLE sessions ADD COLUMN preferred_model TEXT");
    }
    if (!this.hasColumn("sessions", "preferred_reasoning")) {
      this.database.run("ALTER TABLE sessions ADD COLUMN preferred_reasoning TEXT");
    }
    if (!this.hasColumn("sessions", "auto_approve")) {
      this.database.run("ALTER TABLE sessions ADD COLUMN auto_approve INTEGER NOT NULL DEFAULT 0 CHECK (auto_approve IN (0, 1))");
    }
    // Old reads are cut to notes up to this message (forget-reads.ts); null = never decided yet.
    if (!this.hasColumn("sessions", "forget_through")) this.database.run("ALTER TABLE sessions ADD COLUMN forget_through INTEGER");
    if (!this.hasColumn("sessions", "accept_edits")) {
      this.database.run("ALTER TABLE sessions ADD COLUMN accept_edits INTEGER NOT NULL DEFAULT 0 CHECK (accept_edits IN (0, 1))");
    }
    if (!this.hasColumn("sessions", "orchestrate")) {
      this.database.run("ALTER TABLE sessions ADD COLUMN orchestrate INTEGER NOT NULL DEFAULT 0 CHECK (orchestrate IN (0, 1))");
    }
    this.backfillModelMessages();
    this.migrateSearchIndex();
  }

  /// FTS5 index over visible user and assistant messages. SQLite builds
  /// without FTS5 fall back to a bounded LIKE scan in `searchSessions`.
  private migrateSearchIndex(): void {
    const existing = this.database
      .query("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'message_search'")
      .get() as { name: string } | null;
    if (!existing) {
      try {
        this.database.run(
          "CREATE VIRTUAL TABLE message_search USING fts5(content, session_id UNINDEXED, turn_id UNINDEXED)",
        );
      } catch {
        this.ftsEnabled = false;
        return;
      }
      this.ftsEnabled = true;
      this.database.run(`
        INSERT INTO message_search(rowid, content, session_id, turn_id)
        SELECT id, content, session_id, turn_id FROM model_messages
        WHERE role IN ('user', 'assistant') AND content IS NOT NULL AND content <> ''
      `);
    } else {
      this.ftsEnabled = true;
    }
    this.database.run(`
      CREATE TRIGGER IF NOT EXISTS model_messages_search_insert AFTER INSERT ON model_messages
      WHEN new.role IN ('user', 'assistant') AND new.content IS NOT NULL AND new.content <> ''
      BEGIN
        INSERT INTO message_search(rowid, content, session_id, turn_id)
        VALUES (new.id, new.content, new.session_id, new.turn_id);
      END;
      CREATE TRIGGER IF NOT EXISTS model_messages_search_delete AFTER DELETE ON model_messages
      BEGIN
        DELETE FROM message_search WHERE rowid = old.id;
      END;
    `);
  }

  private backfillModelMessages(): void {
    const rows = this.database.query(`
      SELECT turns.id, turns.session_id, turns.content, turns.response_text,
             turns.created_at, turns.completed_at
      FROM turns
      WHERE turns.status = 'completed'
        AND turns.kind = 'chat'
        AND NOT EXISTS (SELECT 1 FROM model_messages WHERE model_messages.turn_id = turns.id)
      ORDER BY turns.rowid
    `).all() as Array<{
      id: string;
      session_id: string;
      content: string;
      response_text: string;
      created_at: string;
      completed_at: string | null;
    }>;
    this.database.transaction(() => {
      for (const row of rows) {
        this.database.query(`
          INSERT INTO model_messages (session_id, turn_id, role, content, created_at)
          VALUES (?, ?, 'user', ?, ?)
        `).run(row.session_id, row.id, row.content, row.created_at);
        const toolCalls = this.database.query(`
          SELECT tool_calls.*
          FROM tool_calls
          JOIN provider_calls ON provider_calls.id = tool_calls.provider_call_id
          WHERE tool_calls.turn_id = ?
          ORDER BY provider_calls.rowid, tool_calls.rowid
        `).all(row.id) as ToolCallRow[];
        const callsByProvider = new Map<string, ToolCallRow[]>();
        for (const call of toolCalls) {
          const calls = callsByProvider.get(call.provider_call_id) ?? [];
          calls.push(call);
          callsByProvider.set(call.provider_call_id, calls);
        }
        for (const calls of callsByProvider.values()) {
          this.database.query(`
            INSERT INTO model_messages (session_id, turn_id, role, content, tool_calls_json, created_at)
            VALUES (?, ?, 'assistant', NULL, ?, ?)
          `).run(row.session_id, row.id, JSON.stringify(calls.map((call) => ({
            id: call.provider_tool_call_id,
            name: call.name,
            arguments: call.arguments_json,
          }))), row.created_at);
          for (const call of calls) {
            this.database.query(`
              INSERT INTO model_messages (session_id, turn_id, role, content, tool_call_id, created_at)
              VALUES (?, ?, 'tool', ?, ?, ?)
            `).run(
              row.session_id,
              row.id,
              call.result_text ?? call.error_message ?? `Error: tool call ended with ${call.status}`,
              call.provider_tool_call_id,
              row.completed_at ?? row.created_at,
            );
          }
        }
        this.database.query(`
          INSERT INTO model_messages (session_id, turn_id, role, content, created_at)
          VALUES (?, ?, 'assistant', ?, ?)
        `).run(row.session_id, row.id, row.response_text, row.completed_at ?? row.created_at);
      }
    })();
  }

  private recoverInterruptedTurns(): void {
    const events = this.database.transaction(() => {
      const toolCalls = this.database.query(`
        SELECT tool_calls.*, turns.session_id
        FROM tool_calls
        JOIN turns ON turns.id = tool_calls.turn_id
        WHERE tool_calls.status IN ('pending', 'running')
        ORDER BY tool_calls.created_at, tool_calls.id
      `).all() as Array<ToolCallRow & { session_id: string }>;
      const toolEvents = toolCalls.map((call) => {
        const now = new Date().toISOString();
        this.database.query(`
          UPDATE tool_calls
          SET status = 'interrupted',
              permission_status = CASE WHEN permission_status = 'pending' THEN 'denied' ELSE permission_status END,
              completed_at = ?
          WHERE id = ?
        `).run(now, call.id);
        return this.insertEvent("tool.call_interrupted", call.session_id, call.turn_id, {
          toolCallId: call.id,
          name: call.name,
        }, now);
      });
      const providerCalls = this.database
        .query(`
          SELECT provider_calls.*, turns.session_id
          FROM provider_calls
          JOIN turns ON turns.id = provider_calls.turn_id
          WHERE provider_calls.status = 'running'
          ORDER BY provider_calls.started_at, provider_calls.id
        `)
        .all() as Array<ProviderCallRow & { session_id: string }>;
      const providerEvents = providerCalls.map((call) => {
        const now = new Date().toISOString();
        this.database
          .query("UPDATE provider_calls SET status = 'interrupted', completed_at = ? WHERE id = ?")
          .run(now, call.id);
        return this.insertEvent(
          "model.request_interrupted",
          call.session_id,
          call.turn_id,
          { providerCallId: call.id, message: "Daemon stopped during the model request" },
          now,
        );
      });
      const turns = this.database
        .query("SELECT * FROM turns WHERE status IN ('queued', 'running') ORDER BY created_at, id")
        .all() as TurnRow[];
      const turnEvents = turns.map((turn) => {
        const now = new Date().toISOString();
        this.database
          .query("UPDATE turns SET status = 'interrupted', completed_at = ? WHERE id = ?")
          .run(now, turn.id);
        return this.insertEvent(
          "turn.interrupted",
          turn.session_id,
          turn.id,
          { message: "Daemon stopped before the turn completed" },
          now,
        );
      });
      return [...toolEvents, ...providerEvents, ...turnEvents];
    })();
    events.forEach((event) => this.eventSink?.(event));
  }

  private rebuildLegacyTurnTables(): void {
    const hasPermissionMode = this.hasColumn("turns", "permission_mode");
    const hasThinkingEnabled = this.hasColumn("turns", "thinking_enabled");
    this.database.run("PRAGMA foreign_keys = OFF");
    // Renaming `turns` must not rewrite other tables' references to it:
    // provider_calls and events keep pointing at "turns", which is rebuilt
    // below, instead of following the rename to the dropped turns_legacy.
    this.database.run("PRAGMA legacy_alter_table = ON");
    try {
      this.database.transaction(() => {
        this.database.run(`
          ALTER TABLE events RENAME TO events_legacy;
          ALTER TABLE turns RENAME TO turns_legacy;
          CREATE TABLE turns (
            id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
            content TEXT NOT NULL,
            response_text TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL,
            created_at TEXT NOT NULL,
            completed_at TEXT,
            permission_mode TEXT NOT NULL DEFAULT 'deny',
            thinking_enabled INTEGER
          );
          INSERT INTO turns (id, session_id, content, response_text, status, created_at, completed_at, permission_mode, thinking_enabled)
          SELECT id, session_id, content, response_text, status, created_at, completed_at,
                 ${hasPermissionMode ? "permission_mode" : "'deny'"},
                 ${hasThinkingEnabled ? "thinking_enabled" : "NULL"}
          FROM turns_legacy;
          CREATE TABLE events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            type TEXT NOT NULL,
            occurred_at TEXT NOT NULL,
            workspace_id TEXT,
            session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
            turn_id TEXT REFERENCES turns(id) ON DELETE CASCADE,
            agent_run_id TEXT,
            payload TEXT NOT NULL
          );
          INSERT INTO events (id, type, occurred_at, workspace_id, session_id, turn_id, agent_run_id, payload)
          SELECT id, type, occurred_at, workspace_id, session_id, turn_id, agent_run_id, payload FROM events_legacy;
          DROP TABLE events_legacy;
          DROP TABLE turns_legacy;
        `);
      })();
    } finally {
      this.database.run("PRAGMA legacy_alter_table = OFF");
      this.database.run("PRAGMA foreign_keys = ON");
    }
  }

  private hasColumn(table: string, column: string): boolean {
    const rows = this.database.query(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    return rows.some((row) => row.name === column);
  }
}

function mapSnapshotFile(row: SnapshotRow): SnapshotFile {
  return {
    path: row.file_path,
    existed: row.kind === "file",
    data: row.content,
    postExisted: row.post_kind === null ? null : row.post_kind === "file",
    postHash: row.post_hash,
    ...(row.reverted_at ? { revertedAt: row.reverted_at } : {}),
  };
}

function mapTurn(row: TurnRow): Turn {
  return {
    id: row.id,
    sessionId: row.session_id,
    content: row.content,
    responseText: row.response_text,
    status: row.status,
    createdAt: row.created_at,
    completedAt: row.completed_at,
    permissionMode: row.permission_mode,
    thinkingEnabled: row.thinking_enabled === null ? null : row.thinking_enabled !== 0,
    ...(row.plan_only ? { planOnly: true } : {}),
    ...(row.kind === "compaction" || row.kind === "themefy" ? { kind: row.kind } : {}),
    ...(row.attachments_json ? { attachments: JSON.parse(row.attachments_json) as TurnAttachment[] } : {}),
    ...(row.from_drive ? { fromDrive: true } : {}),
    ...(row.from_routine ? { fromRoutine: row.from_routine } : {}),
  };
}

function mapProviderCallSnapshot(row: ProviderCallRow): ProviderCallSnapshot {
  const hasUsage = row.input_tokens !== null || row.output_tokens !== null || row.total_tokens !== null;
  return {
    provider: row.provider,
    model: row.model,
    contextPlan: row.context_plan_json ? JSON.parse(row.context_plan_json) as ContextPlan : null,
    usage: hasUsage
      ? {
        inputTokens: row.input_tokens,
        outputTokens: row.output_tokens,
        totalTokens: row.total_tokens,
        ...(row.cached_input_tokens !== null ? { cachedInputTokens: row.cached_input_tokens } : {}),
        ...(row.cache_write_tokens !== null ? { cacheWriteTokens: row.cache_write_tokens } : {}),
      }
      : null,
    ...(row.prefix_json ? { prefix: JSON.parse(row.prefix_json) as PrefixReport } : {}),
    metrics: row.duration_ms === null
      ? null
      : {
        queueDurationMs: row.queue_duration_ms,
        durationMs: row.duration_ms,
        timeToFirstTokenMs: row.time_to_first_token_ms,
      },
  };
}

function mapModelMessage(row: ModelMessageRow): StoredModelMessage {
  if (row.role === "user") {
    if (row.content === null) throw new InvalidStateError(`User model message ${row.id} has no content`);
    return { id: row.id, turnId: row.turn_id, message: { role: "user", content: row.content,
      ...(row.image_artifact_ids_json ? { imageArtifactIds: JSON.parse(row.image_artifact_ids_json) as string[] } : {}),
      ...(row.notes_json ? { notes: JSON.parse(row.notes_json) as import("@demesne/protocol").ChatNote[] } : {}) } };
  }
  if (row.role === "tool") {
    if (row.content === null || !row.tool_call_id) {
      throw new InvalidStateError(`Tool model message ${row.id} is incomplete`);
    }
    return {
      id: row.id,
      turnId: row.turn_id,
      message: { role: "tool", toolCallId: row.tool_call_id, content: row.content,
        ...(row.image_artifact_ids_json ? { imageArtifactIds: JSON.parse(row.image_artifact_ids_json) as string[] } : {}) },
    };
  }
  let toolCalls: Array<{ id: string; name: string; arguments: string }> | undefined;
  if (row.tool_calls_json) {
    const parsed: unknown = JSON.parse(row.tool_calls_json);
    if (!Array.isArray(parsed) || !parsed.every(isStoredToolCall)) {
      throw new InvalidStateError(`Assistant model message ${row.id} has invalid tool calls`);
    }
    toolCalls = parsed;
  }
  return {
    id: row.id,
    turnId: row.turn_id,
    message: {
      role: "assistant",
      content: row.content,
      ...(toolCalls?.length ? { toolCalls } : {}),
      ...(row.responses_json ? { responses: JSON.parse(row.responses_json) as import("@demesne/protocol").ResponsesState } : {}),
    },
  };
}

function isStoredToolCall(value: unknown): value is { id: string; name: string; arguments: string } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const call = value as Record<string, unknown>;
  return typeof call.id === "string" && typeof call.name === "string" && typeof call.arguments === "string";
}

interface RewindRow {
  id: string;
  session_id: string;
  turn_id: string;
  tool_call_id: string | null;
  cut_event_id: number;
  until_event_id: number;
  cut_message_id: number;
  until_message_id: number;
  files_json: string;
  commands: number;
  created_at: string;
  redone_at: string | null;
}

function mapRewind(row: RewindRow): SessionRewind {
  return {
    id: row.id, sessionId: row.session_id, turnId: row.turn_id, toolCallId: row.tool_call_id,
    cutEventId: row.cut_event_id, untilEventId: row.until_event_id, cutMessageId: row.cut_message_id, untilMessageId: row.until_message_id,
    files: JSON.parse(row.files_json) as RewindFile[], commands: row.commands, createdAt: row.created_at, redoneAt: row.redone_at,
  };
}

function mapEvent(row: EventRow): EventEnvelope {
  return {
    schemaVersion: PROTOCOL_VERSION,
    eventId: row.id,
    type: row.type,
    occurredAt: row.occurred_at,
    workspaceId: row.workspace_id,
    sessionId: row.session_id,
    turnId: row.turn_id,
    agentRunId: row.agent_run_id,
    payload: JSON.parse(row.payload) as Record<string, unknown>,
  };
}

function toolResultMetadata(name: string, resultText: string): Record<string, unknown> {
  if (name === "look_at_page") return pageLookMetadata(resultText);
  if (name === "capture_window") return windowCaptureMetadata(resultText);
  if (name === "open" || name === "show") return shownMetadata(resultText);
  let result: unknown;
  try {
    // A result that came with pictures (Foundry's look and try) has a line
    // per picture after its JSON: "Image artifact <id>: <file> (w×h)".
    result = JSON.parse(resultText.replace(/(?:\nImage artifact [^\n]*)+$/, ""));
  } catch {
    return {};
  }
  if (typeof result !== "object" || result === null || Array.isArray(result)) return {};
  const value = result as Record<string, unknown>;
  // A routine the chat made or changed: its card shows when and what.
  if (name === "routine" && typeof value.routine === "string" && ["added", "paused", "resumed", "removed"].includes(value.routine) && typeof value.id === "string" && value.id.length <= 100) {
    return { message: JSON.stringify({ routine: value.routine, id: value.id, when: String(value.when ?? "").slice(0, 100), prompt: String(value.prompt ?? "").slice(0, 600), on: value.on !== false }) };
  }
  if ((name === "foundry_save" || name === "foundry_edit" || name === "foundry_models") && typeof value.id === "string" && /^[\w-]{1,200}$/.test(value.id)
    && typeof value.title === "string" && FOUNDRY_KINDS.includes(value.kind as FoundryKind)
    && typeof value.version === "number" && Number.isSafeInteger(value.version) && value.version > 0) {
    // The chat's chip shows the description, the version's name and the pick (pass 208 A).
    return { message: JSON.stringify({ id: value.id, title: value.title.slice(0, 200), kind: value.kind, version: value.version,
      ...(typeof value.description === "string" && value.description ? { description: value.description.slice(0, 600) } : {}),
      ...(typeof value.note === "string" && value.note ? { note: value.note.slice(0, 300) } : {}),
      ...(value.recommended === true ? { recommended: true } : {}) }) };
  }
  // Pass 241 A: a build's record, with the verdict of its latest look.
  if (name === "foundry_built" && value.built === true && typeof value.id === "string" && /^[\w-]{1,200}$/.test(value.id) && typeof value.title === "string"
    && typeof value.version === "number" && Number.isSafeInteger(value.version) && value.version > 0) {
    return { message: JSON.stringify({ id: value.id, title: value.title.slice(0, 200), kind: "html", version: value.version, built: true,
      ...(typeof value.description === "string" && value.description ? { description: value.description.slice(0, 600) } : {}),
      ...(typeof value.note === "string" && value.note ? { note: value.note.slice(0, 300) } : {}) }) };
  }
  if (name === "edit_file" || name === "write_file") {
    return {
      ...(typeof value.path === "string" ? { path: value.path } : {}),
      ...(typeof value.created === "boolean" ? { created: value.created } : {}),
      ...(typeof value.bytes === "number" ? { bytes: value.bytes } : {}),
    };
  }
  if (name === "move_path") {
    return {
      ...(typeof value.from === "string" ? { from: value.from } : {}),
      ...(typeof value.to === "string" ? { to: value.to } : {}),
      ...(typeof value.moved === "boolean" ? { moved: value.moved } : {}),
    };
  }
  if (name === "delete_path") {
    return {
      ...(typeof value.path === "string" ? { path: value.path } : {}),
      ...(typeof value.deleted === "boolean" ? { deleted: value.deleted } : {}),
      ...(typeof value.bytes === "number" ? { bytes: value.bytes } : {}),
    };
  }
  // A Heartbeat message: who it went to (their face and name) and its id, so
  // the chat can tie the answer back to it.
  if (name === "heartbeat" && typeof value.to === "string" && typeof value.id === "string" && typeof value.name === "string") {
    return { message: JSON.stringify({ id: value.id.slice(0, 80), to: value.to.slice(0, 200), agent: typeof value.agent === "string" ? value.agent.slice(0, 40) : null,
      name: value.name.slice(0, 80), project: typeof value.project === "string" ? value.project.slice(0, 120) : "" }) };
  }
  // Wait and watch: what it waited for and how it ended, for the step row.
  if (name === "wait_for" && ["matched", "exited", "timeout"].includes(String(value.status))) {
    return { message: JSON.stringify({ command: typeof value.command === "string" ? value.command.slice(0, 200) : "", status: value.status, afterMs: typeof value.afterMs === "number" ? value.afterMs : 0,
      line: typeof value.line === "string" ? value.line.slice(0, 300) : null, exitCode: typeof value.exitCode === "number" ? value.exitCode : null,
      tail: typeof value.tail === "string" ? value.tail.slice(-1_200) : "" }) };
  }
  // A test run ended as its tests did: the step says how many failed, and
  // which ones in the lines after it.
  if (name === "run_tests" && typeof value.ok === "boolean") {
    const count = (n: unknown, word: string) => typeof n === "number" && n > 0 ? `${n} ${word}` : "";
    const said = [value.timedOut === true ? "timed out" : "", count(value.failed, "failed"), count(value.passed, "passed"), count(value.skipped, "skipped")].filter(Boolean).join(", ");
    const failures = (Array.isArray(value.failures) ? value.failures : []).flatMap((one) => typeof one === "object" && one !== null ? [one as Record<string, unknown>] : [])
      // Without the lines of source a runner prints around the error: what the
      // test wanted and what it got come after them, and must not be cut off.
      .map((one) => [String(one.name ?? "").slice(0, 200), String(one.message ?? "").split("\n").filter((line) => !/^\s*(>\s*)?(\d+ \||\|\s|\^+$)/.test(line)).join("\n").trim().slice(0, 600)].filter(Boolean).join("\n"));
    return {
      ...(typeof value.exitCode === "number" ? { exitCode: value.exitCode } : {}),
      ...(value.timedOut === true ? { timedOut: true } : {}),
      message: [said || (value.ok ? "passed" : "failed"), ...failures, typeof value.tail === "string" ? value.tail.slice(-1_200) : ""].filter(Boolean).join("\n\n").slice(0, 8_000),
    };
  }
  if (name === "run_command") {
    const limit = 16_000;
    return {
      ...(typeof value.exitCode === "number" ? { exitCode: value.exitCode } : {}),
      ...(typeof value.timedOut === "boolean" ? { timedOut: value.timedOut } : {}),
      ...(typeof value.stdout === "string" ? { stdout: value.stdout.slice(0, limit) } : {}),
      ...(typeof value.stderr === "string" ? { stderr: value.stderr.slice(0, limit) } : {}),
      outputTruncated: value.stdoutTruncated === true || value.stderrTruncated === true
        || (typeof value.stdout === "string" && value.stdout.length > limit)
        || (typeof value.stderr === "string" && value.stderr.length > limit),
    };
  }
  return {};
}

/// How steered words read to the model: the person's, mid-task, to act on now.
export function steerContent(texts: string[]): string {
  return `The user sent this while you were working. Take it into account from your next step on:\n\n${texts.join("\n\n")}`;
}

/// A window the model captured: its app, title and picture, for the chat's
/// screenshot card. "Captured window <id>: <app> — <title>" leads the result.
export function windowCaptureMetadata(resultText: string): Record<string, unknown> {
  const head = /^Captured window [^:\n]*: ([^\n]*)/.exec(resultText);
  const picture = /\nImage artifact ([0-9a-f-]{36}): \S+ \((\d+)×(\d+)\)/.exec(resultText);
  if (!head || !picture) return {};
  const [app = "", ...title] = head[1]!.split(" — ");
  return { message: JSON.stringify({ app: app.slice(0, 120), title: title.join(" — ").slice(0, 200), picture: { id: picture[1], width: Number(picture[2]), height: Number(picture[3]) } }) };
}

/// What open and show put on the right (pass 210 A): its name, the kind, the
/// link, path or app, and the picture when there is one.
export function shownMetadata(resultText: string): Record<string, unknown> {
  const [head = "", ...rest] = resultText.split("\nImage artifact ");
  let value: Record<string, unknown>;
  try { const parsed = JSON.parse(head) as unknown; if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {}; value = parsed as Record<string, unknown>; } catch { return {}; }
  const text = (key: string, max: number) => typeof value[key] === "string" && value[key] ? { [key]: (value[key] as string).slice(0, max) } : {};
  const picture = rest.length ? /^([0-9a-f-]{36}): \S+ \((\d+)×(\d+)\)/.exec(rest[0]!) : null;
  const shown = value.opened === true ? "window" : typeof value.shown === "string" && ["file", "page", "app"].includes(value.shown) ? value.shown : null;
  if (!shown) return {};
  return { message: JSON.stringify({ shown, ...text("name", 200), ...text("app", 120), ...text("title", 200), ...text("target", 2000), ...text("path", 2000), ...text("url", 2000), ...text("kind", 20),
    ...(value.live === true ? { live: true } : {}), ...(picture ? { picture: { id: picture[1], width: Number(picture[2]), height: Number(picture[3]) } } : {}) }) };
}

/// See the app: where it looked, how each step went and its pictures (the
/// session artifacts the engine listed after the report), for the step row.
export function pageLookMetadata(resultText: string): Record<string, unknown> {
  const [head = "", ...rest] = resultText.split("\nImage artifact ");
  let value: Record<string, unknown>;
  try { const parsed = JSON.parse(head) as unknown; if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {}; value = parsed as Record<string, unknown>; } catch { return {}; }
  const labels = Array.isArray(value.pictures) ? value.pictures.filter((item): item is string => typeof item === "string") : [];
  const pictures = rest.map((line, index) => {
    const match = /^([0-9a-f-]{36}): \S+ \((\d+)×(\d+)\)/.exec(line);
    return match ? { id: match[1], width: Number(match[2]), height: Number(match[3]), label: (labels[index] ?? "").slice(0, 120) } : null;
  }).filter((item) => item !== null).slice(0, 3);
  const steps = Array.isArray(value.steps) ? value.steps.filter((item): item is string => typeof item === "string").slice(0, 12).map((line) => line.slice(0, 240)) : [];
  const errors = Array.isArray(value.console_errors) ? value.console_errors.filter((item): item is string => typeof item === "string") : [];
  return { message: JSON.stringify({ url: typeof value.url === "string" ? value.url.slice(0, 500) : "", title: typeof value.title === "string" ? value.title.slice(0, 200) : "",
    width: typeof value.width === "string" ? value.width : "", steps, errors: errors.slice(0, 3).map((line) => line.slice(0, 200)), errorCount: errors.length, pictures }) };
}
