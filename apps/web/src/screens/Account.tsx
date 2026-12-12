import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { useSearchParams } from "react-router"
import { useApi } from "../api/context.tsx"
import { keys, useMe, useConfig } from "../api/queries.ts"
import type { Member } from "../api/types.ts"
import { dollars, points, splitList } from "../lib/format.ts"
import { Notice, PageHeading, Result } from "../shared.tsx"

function Details({ member }: { member: Member }) {
  const api = useApi()
  const cache = useQueryClient()
  const save = useMutation({
    mutationFn: (data: FormData) => {
      const read = (key: string) => String(data.get(key) ?? "").trim()
      return api.me.update({
        displayName: read("name"),
        email: read("email") || null,
        phone: read("phone") || null,
        homeNeighborhood: read("area"),
        interests: splitList(read("interests"))
      })
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: keys.me })
  })
  return (
    <section className="panel">
      <h2>Member details</h2>
      <form
        onChange={() => {
          if (!save.isPending) save.reset()
        }}
        onSubmit={(e) => {
          e.preventDefault()
          save.mutate(new FormData(e.currentTarget))
        }}
      >
        <label>
          Name
          <input name="name" required defaultValue={member.displayName} />
        </label>
        <label>
          Email for RSVPs
          <input name="email" type="email" defaultValue={member.email ?? ""} />
        </label>
        <label>
          Phone
          <input type="tel" name="phone" defaultValue={member.phone ?? ""} />
        </label>
        <label>
          Home neighborhood
          <input name="area" required defaultValue={member.homeNeighborhood} />
        </label>
        <label>
          Interests, separated by commas
          <input name="interests" defaultValue={member.interests.join(", ")} />
        </label>
        <button disabled={save.isPending}>Save details</button>
      </form>
      <Notice error={save.error} />
      {save.isSuccess && <p role="status">Details saved.</p>}
    </section>
  )
}
export function Account() {
  const api = useApi()
  const client = useQueryClient()
  const me = useMe()
  const config = useConfig()
  const [params] = useSearchParams()
  const [redirect, setRedirect] = useState("")
  const action = useMutation({
    mutationFn: async (kind: "connect" | "complete" | "refresh" | "disconnect") => {
      if (kind === "connect") {
        const launch = await api.bilt.signIn()
        location.assign(launch.authorizationUrl)
        return
      }
      if (kind === "complete") await api.bilt.complete(redirect.trim())
      if (kind === "refresh") await api.bilt.refreshProfile()
      if (kind === "disconnect") await api.bilt.disconnect()
      await client.invalidateQueries({ queryKey: keys.me })
    }
  })
  return (
    <>
      <PageHeading kicker="Membership" title="Your account" />
      {params.get("bilt") === "connected" && <p className="notice">Bilt sign-in completed.</p>}
      {params.get("bilt") === "error" && (
        <p className="notice" role="alert">
          {params.get("message") ?? "Bilt sign-in failed."}
        </p>
      )}
      <Result query={me}>
        {(data) => (
          <div className="split">
            <div className="stack">
              <section className="panel">
                <span className="eyebrow">Bilt membership</span>
                <h2>{data.bilt.connected ? "Connected to Bilt" : "Connect your Bilt account"}</h2>
                {data.bilt.connected ? (
                  <>
                    <dl>
                      <dt>Points balance</dt>
                      <dd>
                        {data.profile?.pointsBalance != null ? points(data.profile.pointsBalance) : "Unavailable"}
                      </dd>
                      <dt>Tier</dt>
                      <dd>{data.profile?.statusTier ?? "Unavailable"}</dd>
                      <dt>Bilt Cash</dt>
                      <dd>
                        {data.profile?.biltCashCents != null ? dollars(data.profile.biltCashCents) : "Unavailable"}
                      </dd>
                      <dt>Home neighborhood</dt>
                      <dd>{data.profile?.homeNeighborhood ?? data.member.homeNeighborhood}</dd>
                    </dl>
                    <div className="buttons">
                      <button disabled={action.isPending} onClick={() => action.mutate("refresh")}>
                        Refresh profile
                      </button>
                      <button disabled={action.isPending} onClick={() => action.mutate("disconnect")}>
                        Disconnect
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p>
                      Sign in to see your rewards balance. Bilt returns you to localhost:45454 on the computer
                      running Open Seats.
                    </p>
                    <button
                      className="primary"
                      disabled={action.isPending}
                      onClick={() => action.mutate("connect")}
                    >
                      Connect Bilt
                    </button>
                    <details>
                      <summary>Finish sign-in on another device</summary>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault()
                          action.mutate("complete")
                        }}
                      >
                        <label>
                          Paste the address Bilt sent you to
                          <input
                            type="url"
                            required
                            value={redirect}
                            onChange={(e) => setRedirect(e.target.value)}
                          />
                        </label>
                        <button disabled={action.isPending}>Complete sign-in</button>
                      </form>
                    </details>
                  </>
                )}
                <Notice error={action.error} />
              </section>
              <Details member={data.member} />
            </div>
            <aside className="panel">
              <h2>About this demo</h2>
              <Result query={config}>
                {(c) => (
                  <>
                    <p>Seats are held for {c.holdMinutes} minutes. Bilt staging checkout accepts test payments.</p>
                    <dl>
                      <dt>Merchant booking</dt>
                      <dd>{c.bookerMode === "dry_run" ? "Practice run" : "Live mode"}</dd>
                      {Object.entries(c.services).map(([name, ready]) => (
                        <div className="dl-row" key={name}>
                          <dt>{name === "biltCheckout" ? "Bilt Checkout" : name}</dt>
                          <dd>{ready ? "Configured" : "Unavailable"}</dd>
                        </div>
                      ))}
                    </dl>
                  </>
                )}
              </Result>
            </aside>
          </div>
        )}
      </Result>
    </>
  )
}
