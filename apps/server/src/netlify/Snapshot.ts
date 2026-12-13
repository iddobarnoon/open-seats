import { backup, DatabaseSync } from "node:sqlite"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { gzipSync, gunzipSync } from "node:zlib"
import { databaseFile } from "../db/Sql.ts"

export interface SnapshotStore {
  load(): Promise<{ data: ArrayBuffer; etag: string } | null>
  save(data: ArrayBuffer, previous: string | undefined): Promise<string>
}

// Netlify's writable filesystem is instance-local. SQLite's backup API includes committed WAL pages.
// A separate connection observes changes made by both the marketplace and partner connections.
export async function restore(store: SnapshotStore) {
  const entry = await store.load()
  const dir = await mkdtemp(join(tmpdir(), "open-seats-"))
  const file = join(dir, databaseFile)
  const copy = join(dir, "snapshot.db")
  if (entry) await writeFile(file, gunzipSync(new Uint8Array(entry.data)), { mode: 0o600 })
  const observer = new DatabaseSync(file)
  const version = observer.prepare("PRAGMA data_version")
  let etag = entry?.etag
  let saved = entry ? version.get()?.data_version : undefined
  let tail = Promise.resolve()
  async function persist() {
    const at = version.get()?.data_version
    if (saved !== undefined && saved === at) return
    await backup(observer, copy)
    const bytes = gzipSync(await readFile(copy))
    etag = await store.save(Uint8Array.from(bytes).buffer, etag)
    saved = at
  }
  function flush() {
    const result = tail.then(persist)
    tail = result.catch(() => {})
    return result
  }
  return {
    dir, flush,
    async close() {
      await flush()
      observer.close()
      await rm(dir, { recursive: true, force: true })
    }
  }
}
