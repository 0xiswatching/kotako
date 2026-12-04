import type { ActionResult } from "../../world/actions.ts";
import type { World, WorldEvent, WorldEventKind } from "../../world/world.ts";
import type { ClockAnchor } from "../clock-anchor.ts";
import type { Thought } from "../diary.ts";
import type { Done, LoopState, TurnRecord } from "../heartbeat.ts";
import { createLoop } from "../heartbeat.ts";
import type { MemoryState, Proposal, Report } from "../memory/memory.ts";
import { emptyMemory } from "../memory/memory.ts";
import type { Settled, Spend } from "../mind/mind.ts";
import type { SessionState } from "../mind/session-mind.ts";

/**
 * Pikku's tables in the Durable Object's SQLite database. The Agents SDK
 * keeps its own tables alongside, all prefixed `cf_agents_`.
 */

/**
 * Each entry runs once, in order, and is never edited afterwards. To change
 * the schema, add a new entry to the end.
 */
const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE world (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    state TEXT NOT NULL
  );
  CREATE TABLE loop (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    state TEXT NOT NULL
  );
  CREATE TABLE events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at INTEGER NOT NULL,
    kind TEXT NOT NULL,
    text TEXT NOT NULL
  );
  CREATE INDEX events_at ON events (at);
  `,
  `
  CREATE TABLE clock (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    state TEXT NOT NULL
  );
  `,
  `
  CREATE TABLE turns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    heartbeat INTEGER NOT NULL,
    at INTEGER NOT NULL,
    real_at INTEGER NOT NULL,
    ms INTEGER NOT NULL,
    ok INTEGER NOT NULL,
    error TEXT,
    action TEXT,
    accepted INTEGER,
    model TEXT,
    input_tokens INTEGER NOT NULL,
    cached_tokens INTEGER NOT NULL,
    output_tokens INTEGER NOT NULL,
    reasoning_tokens INTEGER NOT NULL,
    dollars REAL NOT NULL
  );
  CREATE INDEX turns_real_at ON turns (real_at);
  `,
  `
  CREATE TABLE actions (
    call_id TEXT PRIMARY KEY,
    heartbeat INTEGER NOT NULL,
    at INTEGER NOT NULL,
    action TEXT NOT NULL,
    result TEXT NOT NULL
  );
  `,
  `
  CREATE TABLE mind (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    state TEXT NOT NULL
  );
  `,
  `
  CREATE TABLE thoughts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    heartbeat INTEGER NOT NULL,
    day INTEGER NOT NULL,
    at INTEGER NOT NULL,
    place TEXT NOT NULL,
    text TEXT NOT NULL,
    action TEXT,
    accepted INTEGER,
    mood REAL NOT NULL,
    energy REAL NOT NULL
  );
  CREATE INDEX thoughts_day ON thoughts (day, id);
  `,
  `
  CREATE TABLE memory (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    state TEXT NOT NULL
  );
  CREATE TABLE memory_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    day INTEGER NOT NULL,
    real_at INTEGER NOT NULL,
    state TEXT NOT NULL
  );
  `,
  `
  CREATE TABLE sleeps (
    day INTEGER PRIMARY KEY,
    real_at INTEGER NOT NULL,
    ms INTEGER,
    status TEXT NOT NULL,
    error TEXT,
    model TEXT,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    cached_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    reasoning_tokens INTEGER NOT NULL DEFAULT 0,
    dollars REAL NOT NULL DEFAULT 0,
    proposal TEXT,
    report TEXT
  );
  CREATE INDEX sleeps_real_at ON sleeps (real_at);
  `,
  `
  ALTER TABLE sleeps ADD COLUMN attempts INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE sleeps ADD COLUMN tried_at INTEGER NOT NULL DEFAULT 0;
  `,
];

export const migrate = (sql: SqlStorage): void => {
  sql.exec(
    "CREATE TABLE IF NOT EXISTS migrations (version INTEGER PRIMARY KEY)"
  );
  const applied = sql
    .exec<{ version: number }>("SELECT MAX(version) AS version FROM migrations")
    .one().version;
  for (const [index, statements] of MIGRATIONS.entries()) {
    const version = index + 1;
    if (version > (applied ?? 0)) {
      sql.exec(statements);
      sql.exec("INSERT INTO migrations (version) VALUES (?)", version);
    }
  }
};

/** Tables that hold a single row of JSON. */
type StateTable = "world" | "loop" | "clock" | "mind" | "memory";

const loadState = <T>(sql: SqlStorage, table: StateTable): T | null => {
  const [row] = sql
    .exec<{ state: string }>(`SELECT state FROM ${table} WHERE id = 1`)
    .toArray();
  return row ? (JSON.parse(row.state) as T) : null;
};

const saveState = (
  sql: SqlStorage,
  table: StateTable,
  state: unknown
): void => {
  sql.exec(
    `INSERT INTO ${table} (id, state) VALUES (1, ?)
     ON CONFLICT (id) DO UPDATE SET state = excluded.state`,
    JSON.stringify(state)
  );
};

export const loadWorld = (sql: SqlStorage): World | null =>
  loadState<World>(sql, "world");

export const saveWorld = (sql: SqlStorage, world: World): void => {
  saveState(sql, "world", world);
};

export const loadClock = (sql: SqlStorage): ClockAnchor | null =>
  loadState<ClockAnchor>(sql, "clock");

export const saveClock = (sql: SqlStorage, anchor: ClockAnchor): void => {
  saveState(sql, "clock", anchor);
};

/** What the mind itself needs to keep across a restart, if it keeps anything. */
export const loadMind = (sql: SqlStorage): SessionState | null =>
  loadState<SessionState>(sql, "mind");

export const saveMind = (sql: SqlStorage, state: SessionState): void => {
  saveState(sql, "mind", state);
};

/** What Pikku remembers. Before the first sleep, that is nothing. */
export const loadMemory = (sql: SqlStorage): MemoryState => ({
  ...emptyMemory(),
  ...loadState<Partial<MemoryState>>(sql, "memory"),
});

export const saveMemory = (sql: SqlStorage, state: MemoryState): void => {
  saveState(sql, "memory", state);
};

/** How many copies of memory are kept to go back to. */
const SNAPSHOTS_KEPT = 48;

/**
 * Keeps a copy of memory as it stands, so that a sleep which rewrites it
 * badly can be undone. Only the latest copies are kept.
 */
export const snapshotMemory = (
  sql: SqlStorage,
  day: number,
  realAt: number,
  state: MemoryState
): void => {
  sql.exec(
    "INSERT INTO memory_snapshots (day, real_at, state) VALUES (?, ?, ?)",
    day,
    realAt,
    JSON.stringify(state)
  );
  sql.exec(
    `DELETE FROM memory_snapshots WHERE id NOT IN (
       SELECT id FROM memory_snapshots ORDER BY id DESC LIMIT ?
     )`,
    SNAPSHOTS_KEPT
  );
};

/** Puts memory back as it was in the latest copy, and says if there was one. */
export const restoreMemory = (sql: SqlStorage): boolean => {
  const [row] = sql
    .exec<{ id: number; state: string }>(
      "SELECT id, state FROM memory_snapshots ORDER BY id DESC LIMIT 1"
    )
    .toArray();
  if (!row) {
    return false;
  }
  saveState(sql, "memory", JSON.parse(row.state));
  sql.exec("DELETE FROM memory_snapshots WHERE id = ?", row.id);
  return true;
};

/** A loop saved before a field was added is given that field's default. */
export const loadLoop = (sql: SqlStorage): LoopState | null => {
  const stored = loadState<Partial<LoopState>>(sql, "loop");
  return stored === null ? null : { ...createLoop(0), ...stored };
};

export const saveLoop = (sql: SqlStorage, loop: LoopState): void => {
  saveState(sql, "loop", loop);
};

export const appendEvents = (
  sql: SqlStorage,
  events: readonly WorldEvent[]
): void => {
  for (const event of events) {
    sql.exec(
      "INSERT INTO events (at, kind, text) VALUES (?, ?, ?)",
      event.at,
      event.kind,
      event.text
    );
  }
};

// A type alias, not an interface, so it fits the row type SQLite expects.
// oxlint-disable-next-line typescript/consistent-type-definitions
type EventRow = {
  at: number;
  kind: WorldEventKind;
  text: string;
};

/** The latest events, newest first. */
export const recentEvents = (sql: SqlStorage, limit: number): WorldEvent[] =>
  sql
    .exec<EventRow>(
      "SELECT at, kind, text FROM events ORDER BY id DESC LIMIT ?",
      limit
    )
    .toArray();

/** The events between two moments, oldest first. The second is left out. */
export const eventsBetween = (
  sql: SqlStorage,
  from: number,
  to: number
): WorldEvent[] =>
  sql
    .exec<EventRow>(
      "SELECT at, kind, text FROM events WHERE at >= ? AND at < ? ORDER BY id",
      from,
      to
    )
    .toArray();

/** Writes a thought into the diary. */
export const logThought = (sql: SqlStorage, thought: Thought): void => {
  sql.exec(
    `INSERT INTO thoughts (
       heartbeat, day, at, place, text, action, accepted, mood, energy
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    thought.heartbeat,
    thought.day,
    thought.at,
    thought.place,
    thought.text,
    thought.action,
    thought.accepted,
    thought.mood,
    thought.energy
  );
};

/** Everything Pikku thought on one day, oldest first. */
export const thoughtsOn = (sql: SqlStorage, day: number): Thought[] =>
  sql
    .exec<Thought>(
      `SELECT heartbeat, day, at, place, text, action, accepted, mood, energy
       FROM thoughts WHERE day = ? ORDER BY id`,
      day
    )
    .toArray();

/** When a turn really happened and how long it really took, in milliseconds. */
export interface Timing {
  realAt: number;
  ms: number;
}

const flag = (value: boolean | null): number | null => {
  if (value === null) {
    return null;
  }
  return value ? 1 : 0;
};

/** Writes down how a turn went and what it cost. */
export const logTurn = (
  sql: SqlStorage,
  turn: TurnRecord,
  timing: Timing
): void => {
  const { spend } = turn;
  sql.exec(
    `INSERT INTO turns (
       heartbeat, at, real_at, ms, ok, error, action, accepted, model,
       input_tokens, cached_tokens, output_tokens, reasoning_tokens, dollars
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    turn.heartbeat,
    turn.at,
    timing.realAt,
    timing.ms,
    flag(turn.ok),
    turn.error,
    turn.action,
    flag(turn.accepted),
    spend?.model ?? null,
    spend?.usage.input ?? 0,
    spend?.usage.cached ?? 0,
    spend?.usage.output ?? 0,
    spend?.usage.reasoning ?? 0,
    spend?.dollars ?? 0
  );
};

/** Fills in what a turn cost, once that is known. */
export const settleTurn = (sql: SqlStorage, settled: Settled): void => {
  const { spend } = settled;
  sql.exec(
    `UPDATE turns
     SET model = ?, input_tokens = ?, cached_tokens = ?, output_tokens = ?,
         reasoning_tokens = ?, dollars = ?
     WHERE heartbeat = ?`,
    spend.model,
    spend.usage.input,
    spend.usage.cached,
    spend.usage.output,
    spend.usage.reasoning,
    spend.dollars,
    settled.heartbeat
  );
};

/** What has been spent on models, in dollars, since a real time. */
export const spentSince = (sql: SqlStorage, realAt: number): number =>
  sql
    .exec<{ dollars: number }>(
      `SELECT
         COALESCE((SELECT SUM(dollars) FROM turns WHERE real_at >= ?), 0) +
         COALESCE((SELECT SUM(dollars) FROM sleeps WHERE real_at >= ?), 0)
         AS dollars`,
      realAt,
      realAt
    )
    .one().dollars;

/** When a night's work is being begun, and how often it may be. */
export interface SleepStart {
  /** The world time now. */
  at: number;
  realAt: number;
  /** How many times one night's work may be begun in all. */
  attempts: number;
  /** How long after a failed try the next may begin, in world milliseconds. */
  retryAfterMs: number;
}

/**
 * Notes that the work of a night's sleep is beginning, and says whether it
 * may. Each day's is done once. One that failed may be tried again, a while
 * later, until its tries run out.
 */
export const beginSleep = (
  sql: SqlStorage,
  day: number,
  start: SleepStart
): boolean => {
  const [begun] = sql
    .exec<{ status: string; attempts: number; tried_at: number }>(
      "SELECT status, attempts, tried_at FROM sleeps WHERE day = ?",
      day
    )
    .toArray();
  if (!begun) {
    sql.exec(
      `INSERT INTO sleeps (day, real_at, status, attempts, tried_at)
       VALUES (?, ?, 'running', 1, ?)`,
      day,
      start.realAt,
      start.at
    );
    return true;
  }
  if (
    begun.status !== "failed" ||
    begun.attempts >= start.attempts ||
    start.at - begun.tried_at < start.retryAfterMs
  ) {
    return false;
  }
  sql.exec(
    `UPDATE sleeps
     SET status = 'running', attempts = attempts + 1, tried_at = ?, error = NULL
     WHERE day = ?`,
    start.at,
    day
  );
  return true;
};

/** How the work of a night's sleep ended. */
export interface SleepEnd {
  ok: boolean;
  /** How long it really took, in milliseconds. */
  ms: number;
  error: string | null;
  spend: Spend | null;
  /** What was proposed, and what the rules made of it. */
  proposal: Proposal | null;
  report: Report | null;
}

export const endSleep = (sql: SqlStorage, day: number, end: SleepEnd): void => {
  const { spend } = end;
  sql.exec(
    // What an earlier try at the same night cost is kept and added to.
    `UPDATE sleeps
     SET ms = ?, status = ?, error = ?, model = COALESCE(?, model),
         input_tokens = input_tokens + ?,
         cached_tokens = cached_tokens + ?,
         output_tokens = output_tokens + ?,
         reasoning_tokens = reasoning_tokens + ?,
         dollars = dollars + ?, proposal = ?, report = ?
     WHERE day = ?`,
    end.ms,
    end.ok ? "done" : "failed",
    end.error,
    spend?.model ?? null,
    spend?.usage.input ?? 0,
    spend?.usage.cached ?? 0,
    spend?.usage.output ?? 0,
    spend?.usage.reasoning ?? 0,
    spend?.dollars ?? 0,
    end.proposal === null ? null : JSON.stringify(end.proposal),
    end.report === null ? null : JSON.stringify(end.report),
    day
  );
};

/**
 * Gives up on any night's work that was under way. It is called when the
 * server starts, by which time whatever was doing that work has gone.
 */
export const abandonSleeps = (sql: SqlStorage): void => {
  sql.exec(
    `UPDATE sleeps SET status = 'failed', error = 'Interrupted by a restart.'
     WHERE status = 'running'`
  );
};

/**
 * Writes an action down by the ID of the call that asked for it. A call can
 * only be written down once: a second attempt fails, and takes the rest of
 * its transaction with it.
 */
export const recordAction = (sql: SqlStorage, done: Done): void => {
  sql.exec(
    "INSERT INTO actions (call_id, heartbeat, at, action, result) VALUES (?, ?, ?, ?, ?)",
    done.callId,
    done.heartbeat,
    done.at,
    JSON.stringify(done.action),
    JSON.stringify(done.result)
  );
};

/** The result of an action that has been carried out, if this call has been. */
export const findAction = (
  sql: SqlStorage,
  callId: string
): ActionResult | null => {
  const [row] = sql
    .exec<{ result: string }>(
      "SELECT result FROM actions WHERE call_id = ?",
      callId
    )
    .toArray();
  return row ? (JSON.parse(row.result) as ActionResult) : null;
};
