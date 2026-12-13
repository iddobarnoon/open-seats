/* Seeds data/open-seats.db with simulated NYC studio data.
 * Everything here is SIMULATED: studios, classes, fill rates, demand signals,
 * visit history and card-spend aggregates. Times are relative to "now" so the
 * demo always has a class starting within 48 hours. Run: npm run seed */
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

import { DDL } from "../src/db/ddl";
import { seedStudios } from "../src/db/seed";

const DB_DIR = path.join(process.cwd(), "data");
fs.mkdirSync(DB_DIR, { recursive: true });
const db = new Database(path.join(DB_DIR, "open-seats.db"));
db.exec(DDL);

db.transaction(() => seedStudios(db))();

const counts = db.prepare(`SELECT
  (SELECT count(*) FROM studio) studios, (SELECT count(*) FROM class_session) sessions,
  (SELECT count(*) FROM demand_signal) signals, (SELECT count(*) FROM visit_history) visits`).get();
console.log("Seeded (simulated data):", counts);
