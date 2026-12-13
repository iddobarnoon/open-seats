import { AsyncLocalStorage } from "node:async_hooks"
import { drizzle, type NodeSQLiteDatabase } from "drizzle-orm/node-sqlite"
import type { DatabaseSync } from "node:sqlite"

export * from "../db/schema.ts"

// The Next demo has its own db module. In the workspace, bind each request to
// the connection owned by its Effect server (including parallel test servers).
const connections = new AsyncLocalStorage<NodeSQLiteDatabase>()
export function bindDatabase(sqlite: DatabaseSync) {
  const connection = drizzle({ client: sqlite })
  return <A>(run: () => A) => connections.run(connection, run)
}

function current() {
  const connection = connections.getStore()
  if (!connection) throw new Error("Partner database outside of request scope")
  return connection
}

export const db = {
  get select() { return current().select.bind(current()) },
  get insert() { return current().insert.bind(current()) },
  get update() { return current().update.bind(current()) },
  get delete() { return current().delete.bind(current()) },
  get transaction() { return current().transaction.bind(current()) }
}
