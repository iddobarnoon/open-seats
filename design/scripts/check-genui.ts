/* Checks the concierge's generative-UI contract against the prototype. Run from design/:
     npx tsx --tsconfig tsconfig.json scripts/check-genui.ts
   1. Every case routes to the answer kind (and find/faq id) it was designed for.
   2. Every catalog block is used by at least one case, so nothing in the catalog is untested.
   3. Every action that names a safety rule points at a real one. */
import { CASES } from "@/lib/cases";
import { caseOf, ctxKind, route, whenOf } from "@/lib/concierge";
import { CATALOG, EVALS, SAFETY } from "@/lib/genui";

let fail = 0;
for (const c of CASES) {
  if (c.want === null) continue;
  const f = caseOf(c.ask);
  const kind = f?.kind === "faq" ? "faq" : c.ctx ? ctxKind(c.ask) : route(c.ask);
  const id = (f ?? whenOf(c.ask))?.id ?? "";
  const idOk = !(c.want === "find" || c.want === "faq") || id === (c.findId ?? c.id);
  if (kind !== c.want || !idOk) { fail++; console.log(`✗ ${c.id}: "${c.ask}" → ${kind}${id ? `/${id}` : ""}, designed ${c.want}${c.findId !== undefined ? `/${c.findId}` : ""}`); }
}
const used = new Set(EVALS.flatMap((e) => e.blocks));
for (const b of Object.keys(CATALOG)) if (!used.has(b as keyof typeof CATALOG)) { fail++; console.log(`✗ block "${b}" has no case`); }
for (const [b, e] of Object.entries(CATALOG)) for (const a of e.actions) if (a.safety && !(a.safety in SAFETY)) { fail++; console.log(`✗ ${b} → ${a.label}: unknown safety rule ${a.safety}`); }
console.log(fail ? `${fail} problem(s)` : `All ${CASES.length} cases route as designed; all ${Object.keys(CATALOG).length} blocks are covered.`);
process.exitCode = fail ? 1 : 0;
