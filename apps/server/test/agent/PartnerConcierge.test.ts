import { DatabaseSync } from "node:sqlite"
import { createPartnerTables, partnerHandler } from "@open-seats/partner/server"
import { expect, it } from "vitest"
import { Schema } from "effect"

const reply = Schema.decodeUnknownSync(Schema.Struct({
  reply: Schema.String, blocks: Schema.Array(Schema.Struct({ kind: Schema.String })),
  chips: Schema.Array(Schema.String), by: Schema.String
}))

it("renders studio reports, respects plan access and only proposes rule changes", async () => {
  const db = new DatabaseSync(":memory:")
  try {
    createPartnerTables(db, "")
    const handler = partnerHandler(db)
    const post = (studio: string, messages: unknown) => handler(new Request("http://localhost/api/partner/" + studio + "/chat", {
      method: "POST", body: JSON.stringify({ messages })
    }))
    const ask = async (text: string, studio = "studio_kiln") => {
      const res = await post(studio, [{ role: "user", text }])
      expect(res.status).toBe(200)
      return reply(await res.json())
    }
    expect((await post("studio_kiln", [null])).status).toBe(400)
    expect((await post("studio_kiln", [{ role: "assistant", text: "yes" }])).status).toBe(400)
    const revenue = await ask("How did Bilt do for me this month?")
    expect(revenue.by).toBe("rules")
    expect(revenue.blocks).toEqual([{ kind: "revenue" }])
    expect(revenue.chips.length).toBeGreaterThan(0)
    expect((await ask("Show weekly revenue")).blocks).toEqual([{ kind: "weekly" }])
    expect((await ask("Show customer segments", "studio_inkpress")).blocks).toEqual([])
    const before = db.prepare("SELECT * FROM studio WHERE id = ?").get("studio_kiln")
    const result = await ask("Change the floor to $21")
    expect(result.blocks).toEqual([{ kind: "proposeRules" }])
    expect(db.prepare("SELECT * FROM studio WHERE id = ?").get("studio_kiln")).toEqual(before)
  } finally { db.close() }
})
