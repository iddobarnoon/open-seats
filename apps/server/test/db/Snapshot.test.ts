import { DatabaseSync } from "node:sqlite"
import { join } from "node:path"
import { expect, it } from "vitest"
import { databaseFile } from "../../src/db/Sql.ts"
import { restore, type SnapshotStore } from "../../src/netlify/Snapshot.ts"

it("persists committed WAL pages and serializes concurrent checkpoints across restarts", async () => {
  let current: Awaited<ReturnType<SnapshotStore["load"]>> = null
  let writes = 0
  const store: SnapshotStore = {
    load: async () => current,
    save: async (data, previous) => {
      expect(previous).toBe(current?.etag)
      current = { data, etag: String(++writes) }
      return current.etag
    }
  }
  const first = await restore(store)
  const db = new DatabaseSync(join(first.dir, databaseFile))
  db.exec("PRAGMA journal_mode=WAL; CREATE TABLE seats(n INTEGER); INSERT INTO seats VALUES(2)")
  await Promise.all([first.flush(), first.flush()])
  expect(writes).toBe(1)
  db.exec("UPDATE seats SET n=1")
  await first.flush()
  expect(writes).toBe(2)
  db.close()
  await first.close()
  const second = await restore(store)
  const other = new DatabaseSync(join(second.dir, databaseFile))
  expect(other.prepare("SELECT n FROM seats").get()?.n).toBe(1)
  other.close()
  await second.close()
})
