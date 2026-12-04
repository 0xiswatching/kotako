import type { World, WorldEvent, WorldEventKind } from "../../world/world.ts";
import type { ClockAnchor } from "../clock-anchor.ts";
import type { LoopState } from "../heartbeat.ts";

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
type StateTable = "world" | "loop" | "clock";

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

export const loadLoop = (sql: SqlStorage): LoopState | null =>
  loadState<LoopState>(sql, "loop");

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
