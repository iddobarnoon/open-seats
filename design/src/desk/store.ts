import { promises as fs } from "fs";
import path from "path";
import seed from "./seed.json";

/* One JSON store at .data/desk.json. The first read fills it from the seed; after that new entries go to the
   store only. Writes queue one at a time, since the page and sessions both write the whole file. */
export const COLLECTIONS = ["tasks", "decisions", "changes", "archive", "feedback", "screens"] as const;
export type Collection = (typeof COLLECTIONS)[number];
type Entry = Record<string, unknown> & { id: string };
type Store = Record<Collection, Entry[]>;

const FILE = path.join(process.cwd(), ".data", "desk.json");
let queue: Promise<unknown> = Promise.resolve();

export async function read(): Promise<Store> {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf8"));
  } catch {
    const s = Object.fromEntries(COLLECTIONS.map((c) => [c, (seed as unknown as Store)[c] ?? []])) as Store;
    await fs.mkdir(path.dirname(FILE), { recursive: true });
    await fs.writeFile(FILE, JSON.stringify(s, null, 2));
    return s;
  }
}

export function write(fn: (s: Store) => Store | void) {
  const run = queue.then(async () => {
    const s = await read();
    const next = fn(s) ?? s;
    await fs.writeFile(FILE, JSON.stringify(next, null, 2));
    return next;
  });
  queue = run.catch(() => {});
  return run;
}
