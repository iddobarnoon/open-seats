import "server-only";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import path from "node:path";
import fs from "node:fs";
import * as schema from "./schema";

const DB_PATH = path.join(process.cwd(), "data", "open-seats.db");

function open() {
  if (!fs.existsSync(DB_PATH)) {
    throw new Error("Database not found. Run `npm run seed` first.");
  }
  const sqlite = new Database(DB_PATH);
  sqlite.pragma("journal_mode = WAL");
  return drizzle(sqlite, { schema });
}

const g = globalThis as unknown as { __openSeatsDb?: ReturnType<typeof open> };
export const db = g.__openSeatsDb ?? (g.__openSeatsDb = open());
export * from "./schema";
