import "server-only";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import path from "node:path";
import fs from "node:fs";
import * as schema from "./schema";
import { RULE_SET_DDL } from "./ddl";

const DB_PATH = path.join(process.cwd(), "data", "open-seats.db");

function open() {
  if (!fs.existsSync(DB_PATH)) {
    throw new Error("Database not found. Run `npm run seed` first.");
  }
  const sqlite = new Database(DB_PATH);
  sqlite.pragma("journal_mode = WAL");
  migrate(sqlite);
  return drizzle(sqlite, { schema });
}

/** Bring an older seeded database up to date (Neighborhood OS tier, offered slots, release-below cap, rule sets), keeping its data. */
function migrate(sqlite: Database.Database) {
  const cols = sqlite.prepare("PRAGMA table_info(studio)").all() as { name: string }[];
  if (!cols.some((c) => c.name === "neighborhood_os")) {
    sqlite.exec("ALTER TABLE studio ADD COLUMN neighborhood_os INTEGER NOT NULL DEFAULT 1");
    // The seed's Open Seats-only partner, and studios not on Open Seats at all.
    sqlite.exec("UPDATE studio SET neighborhood_os = 0 WHERE id = 'studio_inkpress' OR is_bilt_partner = 0");
  }
  if (!cols.some((c) => c.name === "offered_slots")) sqlite.exec("ALTER TABLE studio ADD COLUMN offered_slots TEXT");
  if (!cols.some((c) => c.name === "release_below_pct")) sqlite.exec("ALTER TABLE studio ADD COLUMN release_below_pct REAL NOT NULL DEFAULT 0.7");
  sqlite.exec(RULE_SET_DDL);
  // Class details the owner sets when adding or moving a class from the partner app.
  const clsCols = sqlite.prepare("PRAGMA table_info(class_session)").all() as { name: string }[];
  for (const [c, t] of [["description", "TEXT"], ["instructor", "TEXT"], ["duration_minutes", "INTEGER"]]) {
    if (clsCols.length && !clsCols.some((x) => x.name === c)) sqlite.exec(`ALTER TABLE class_session ADD COLUMN ${c} ${t}`);
  }
  const chgCols = sqlite.prepare("PRAGMA table_info(schedule_change)").all() as { name: string }[];
  if (!chgCols.some((x) => x.name === "follow_ups")) sqlite.exec("ALTER TABLE schedule_change ADD COLUMN follow_ups TEXT");
  // Owner-built automation flows: trigger from the catalog, its params, and the steps (all JSON text, nullable).
  const autoCols = sqlite.prepare("PRAGMA table_info(automation)").all() as { name: string }[];
  for (const c of ["trigger_key", "trigger_params", "steps"]) {
    if (autoCols.length && !autoCols.some((x) => x.name === c)) sqlite.exec(`ALTER TABLE automation ADD COLUMN ${c} TEXT`);
  }
}

const g = globalThis as unknown as { __openSeatsDb?: ReturnType<typeof open> };
export const db = g.__openSeatsDb ?? (g.__openSeatsDb = open());
export * from "./schema";
