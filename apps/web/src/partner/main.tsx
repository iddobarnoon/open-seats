import { useEffect } from "react"
import { makeLiveApi } from "../api/live.ts"
import { createRoot } from "react-dom/client"
import { BrowserRouter, useLocation } from "react-router"
import PartnerApp, { type Tab } from "@open-seats/partner/client"
import "@open-seats/partner/styles.css"

const paths = new Map<string, Tab>([
  ["/partner", "home"], ["/partner/open-seats", "open-seats"], ["/partner/reports", "reports"],
  ["/partner/crm", "crm"], ["/partner/marketing", "marketing"], ["/partner/concierge", "concierge"],
  ["/partner/demand", "demand"], ["/partner/guests", "guests"]
])

function Dashboard() {
  const { pathname, search } = useLocation()
  useEffect(() => makeLiveApi().activity.subscribe({
    onActivity: event => {
      if (event.kind === "booking" || event.kind === "listing") {
        window.dispatchEvent(new Event("partner:data-changed"))
      }
    }
  }), [])
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  const params = new URLSearchParams(search)
  const tab = paths.get(pathname.replace(/\/+$/, ""))
  const studioId = params.get("studio")
  const focus = params.get("focus")
  if (!tab || !studioId || !/^[\w-]+$/.test(studioId)) return <a href="/partner">Return to partner home</a>
  return <PartnerApp key={studioId} studioId={studioId} tab={tab} {...(focus ? { focus } : {})} />
}

export function mount() {
  document.title = "Open Seats · Partner dashboard"
  const url = new URL(window.location.href)
  if (["/merchant", "/desktop/merchant"].includes(url.pathname.replace(/\/+$/, ""))) url.pathname = "/partner"
  if (url.pathname === "/partner/results") url.pathname = "/partner/reports"
  if (!url.searchParams.get("studio")) {
    let studio = "studio_kiln"
    try { studio = localStorage.getItem("openseats.partner") || studio } catch { /* storage disabled */ }
    url.searchParams.set("studio", studio)
  }
  history.replaceState(null, "", url)
  const element = document.getElementById("root")
  if (!element) return
  const root = createRoot(element)
  import.meta.hot?.dispose(() => root.unmount())
  root.render(<BrowserRouter><Dashboard /></BrowserRouter>)
}
