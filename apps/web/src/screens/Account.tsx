import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { Link, useSearchParams } from "react-router"
import { useApi } from "../api/context.tsx"
import { keys, useMe, useConfig } from "../api/queries.ts"
import type { Member, MeView } from "../api/types.ts"
import { Icon } from "../components/Shell.tsx"
import { dollars, points, splitList } from "../lib/format.ts"
import { Notice, PageHeading, Result } from "../shared.tsx"

const primary = "h-11 rounded-full bg-[#000a14] px-5 text-[14px] font-medium text-white disabled:opacity-30"
const secondary = "h-11 rounded-full bg-[#f0f0f0] px-5 text-[14px] font-medium hover:bg-[#e6e6e6] disabled:opacity-30"
const field = "mt-1.5 block h-11 w-full rounded-[12px] border border-[#e1e4e6] bg-white px-3 text-[15px] text-[#000a14] focus:border-[#6b6b6b]"
const muted = "mt-1 text-[14px] text-[#6b6b6b]"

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
        homeNeighborhood: read("area")
      })
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: keys.me })
  })
  return (
    <section className="mt-12">
      <h2 className="text-[20px] font-medium">Member details</h2>
      <p className={muted}>Your neighborhood and booking details are saved to Open Seats.</p>
      <form
        className="mt-4 rounded-[20px] bg-[#f8f8f8] p-5"
        onChange={() => save.reset()}
        onSubmit={(event) => {
          event.preventDefault()
          if (!save.isPending) save.mutate(new FormData(event.currentTarget))
        }}
      >
        <fieldset disabled={save.isPending} className="grid gap-4 text-[14px] sm:grid-cols-2">
          <label>
            Name
            <input className={field} name="name" autoComplete="name" required pattern=".*\S.*" defaultValue={member.displayName} />
          </label>
          <label>
            Home neighborhood
            <input className={field} name="area" key={member.homeNeighborhood} required pattern=".*\S.*" defaultValue={member.homeNeighborhood} />
          </label>
          <label>
            Email for RSVPs
            <input className={field} name="email" type="email" autoComplete="email" defaultValue={member.email ?? ""} />
          </label>
          <label>
            Phone
            <input className={field} type="tel" name="phone" autoComplete="tel" defaultValue={member.phone ?? ""} />
          </label>
        </fieldset>
        <Notice error={save.error} />
        <div className="mt-5 flex items-center justify-end gap-4">
          {save.isSuccess && <p role="status" className="text-[13px] text-good">Details saved.</p>}
          <button className={primary} disabled={save.isPending}>{save.isPending ? "Saving…" : "Save details"}</button>
        </div>
      </form>
    </section>
  )
}

function Interests({ member }: { member: Member }) {
  const api = useApi()
  const cache = useQueryClient()
  const [draft, setDraft] = useState<string | null>(null)
  const save = useMutation({
    mutationFn: (interests: readonly string[]) => api.me.update({ interests }),
    onSuccess: async (updated) => {
      await cache.cancelQueries({ queryKey: keys.me })
      cache.setQueryData<MeView>(keys.me, current => current && { ...current, member: updated })
      setDraft(null)
    }
  })
  const additions = splitList(draft ?? "")
  return (
    <section className="mt-12">
      <h2 className="text-[20px] font-medium">What you want more of</h2>
      <p className={muted}>
        Add your own interests here or{" "}
        <Link className="font-medium text-[#000a14] underline underline-offset-4" to="/onboarding" state="edit">edit your preferences</Link>.
      </p>
      <div className="mt-4 flex flex-wrap gap-2.5">
        {member.interests.map((item, index) => (
          <span key={index} className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-full bg-[#e6e8eb] py-1 pr-2 pl-5 text-[15px] font-medium">
            <span className="break-words">{item}</span>
            <button aria-label={`Remove ${item}`} disabled={save.isPending}
              onClick={() => save.mutate(member.interests.filter((_, i) => i !== index))}
              className="grid size-7 shrink-0 place-items-center rounded-full text-[#6b6b6b] hover:bg-white">×</button>
          </span>
        ))}
        {draft === null ? (
          <button disabled={save.isPending} onClick={() => setDraft("")}
            className="flex h-11 items-center gap-1.5 rounded-full border border-[#e1e4e6] px-5 text-[15px] font-medium text-[#6b6b6b] hover:border-[#b3b7bb]">
            <Icon name="plus" size={14} /> Add your own
          </button>
        ) : (
          <form
            className="flex h-11 max-w-full items-center gap-1.5 rounded-full border border-[#b3b7bb] pr-1.5 pl-5"
            onSubmit={(event) => {
              event.preventDefault()
              if (!additions.length || save.isPending) return
              const interests = [...member.interests]
              for (const item of additions) {
                if (!interests.some(existing => existing.toLowerCase() === item.toLowerCase())) interests.push(item)
              }
              save.mutate(interests)
            }}
          >
            <input autoFocus aria-label="Interests, separated by commas" disabled={save.isPending} value={draft}
              onChange={(event) => setDraft(event.target.value)} placeholder="e.g. Salsa"
              className="w-[180px] min-w-0 bg-transparent text-[15px] outline-none" />
            <button type="button" aria-label="Cancel adding interest" disabled={save.isPending} onClick={() => setDraft(null)} className="size-7 text-[#6b6b6b]">×</button>
            <button disabled={save.isPending || !additions.length} className="h-8 rounded-full bg-[#000a14] px-3 text-[13px] font-medium text-white disabled:opacity-30">Add</button>
          </form>
        )}
      </div>
      <Notice error={save.error} />
      {save.isPending && <p role="status" className={muted}>Saving interests…</p>}
    </section>
  )
}

function Membership({ data }: { data: MeView }) {
  const api = useApi()
  const client = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [redirect, setRedirect] = useState("")
  const action = useMutation({
    mutationFn: async (kind: "connect" | "complete" | "refresh" | "disconnect") => {
      if (kind === "connect") {
        const launch = await api.bilt.signIn()
        location.assign(launch.authorizationUrl)
        return
      }
      if (kind === "complete") {
        await api.bilt.complete(redirect.trim())
        setRedirect("")
      }
      if (kind === "refresh") await api.bilt.refreshProfile()
      if (kind === "disconnect") await api.bilt.disconnect()
      await client.invalidateQueries({ queryKey: keys.me })
      if (params.has("bilt")) setParams({}, { replace: true })
    }
  })
  const { bilt, profile } = data
  return (
    <section className="mt-10">
      <h2 className="text-[30px] font-semibold leading-[1.15] tracking-[-0.02em] sm:text-[38px]">
        {bilt.connected ? "Connected to Bilt" : "Connect your Bilt account"}
      </h2>
      {params.get("bilt") === "connected" && bilt.connected && <p role="status" className="mt-3 text-[14px] text-good">Bilt sign-in completed.</p>}
      {params.get("bilt") === "error" && <p role="alert" className="mt-3 text-[14px] text-red-800">{params.get("message") ?? "Bilt sign-in failed."}</p>}
      {bilt.connected ? (
        <>
          <dl className="mt-5 grid gap-3 sm:grid-cols-2">
            {[
              ["Points balance", profile?.pointsBalance != null ? points(profile.pointsBalance) : "Unavailable"],
              ["Bilt Cash", profile?.biltCashCents != null ? dollars(profile.biltCashCents) : "Unavailable"],
              ["Tier", profile?.statusTier ?? "Unavailable"],
              ["Home neighborhood", profile?.homeNeighborhood ?? data.member.homeNeighborhood]
            ].map(([label, value]) => (
              <div className="rounded-[16px] bg-[#f8f8f8] p-4" key={label}>
                <dt className="text-[13px] text-[#6b6b6b]">{label}</dt>
                <dd className="mt-1 text-[17px] font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 flex flex-wrap gap-2">
            <button className={primary} disabled={action.isPending} onClick={() => action.mutate("refresh")}>
              {action.isPending && action.variables === "refresh" ? "Refreshing…" : "Refresh profile"}
            </button>
            <button className={secondary} disabled={action.isPending} onClick={() => action.mutate("disconnect")}>Disconnect</button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-3 text-[14px] text-[#6b6b6b]">
            Sign in to see your rewards balance. Bilt returns you to localhost:45454 on the computer running Open Seats.
          </p>
          <button className={primary + " mt-5"} disabled={action.isPending} onClick={() => action.mutate("connect")}>
            {action.isPending && action.variables === "connect" ? "Connecting…" : "Connect Bilt"}
          </button>
          <details className="mt-5 text-[14px]">
            <summary className="cursor-pointer text-[#6b6b6b]">Finish sign-in on another device</summary>
            <form className="mt-4 rounded-[20px] border border-[#c4c8cc] p-5"
              onSubmit={(event) => {
                event.preventDefault()
                if (!action.isPending) action.mutate("complete")
              }}>
              <label>
                Paste the address Bilt sent you to
                <input className={field} type="url" required value={redirect} autoComplete="off"
                  onChange={(event) => setRedirect(event.target.value)} />
              </label>
              <button className={primary + " mt-4"} disabled={action.isPending}>Complete sign-in</button>
            </form>
          </details>
        </>
      )}
      <Notice error={action.error} />
    </section>
  )
}

export function Account() {
  const me = useMe()
  const config = useConfig()
  return (
    <div className="mx-auto w-full max-w-[760px] pb-20 text-[#000a14]">
      <PageHeading title="Your account" />
      <Result query={me}>
        {(data) => (
          <>
            <Membership data={data} />
            <Details member={data.member} />
            <Interests member={data.member} />
          </>
        )}
      </Result>
      <section className="mt-12">
        <h2 className="text-[20px] font-medium">About this demo</h2>
        <Result query={config}>
          {(c) => (
            <>
              <p className={muted}>Holds last {c.holdMinutes} minutes. Bilt staging checkout accepts test payments.</p>
              <dl className="mt-4 divide-y divide-white rounded-[20px] bg-[#f8f8f8] text-[14px]">
                <div className="flex justify-between px-5 py-4">
                  <dt>Merchant booking</dt>
                  <dd className="font-medium">{c.bookerMode === "dry_run" ? "Practice run" : "Live mode"}</dd>
                </div>
                {Object.entries(c.services).map(([name, ready]) => (
                  <div className="flex justify-between px-5 py-4" key={name}>
                    <dt>{name === "biltCheckout" ? "Bilt Checkout" : name === "claude" ? "Claude" : "String"}</dt>
                    <dd className="text-[#6b6b6b]">{ready ? "Configured" : "Unavailable"}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </Result>
      </section>
    </div>
  )
}
