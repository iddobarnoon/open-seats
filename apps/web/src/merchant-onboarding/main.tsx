import icon from "../../../../prototypes/merchant-onboarding/src/app/icon.svg"

import { createRoot } from "react-dom/client"
import { lazy, Suspense } from "react"
import Landing from "./Landing.tsx"
import "./styles.css"

const Setup = lazy(() => import("./Setup.tsx"))

export function mount(setup: boolean) {
  document.title = "Open Seats™ for merchants · Bilt Neighborhood OS"
  document.querySelector('meta[name="description"]')?.setAttribute("content",
    "Fill last-minute empty seats with Bilt members who live a few blocks away.")
  document.querySelector('link[rel="icon"]')?.setAttribute("href", icon)
  const element = document.getElementById("root")
  if (!element) return
  const root = createRoot(element)
  import.meta.hot?.dispose(() => root.unmount())
  root.render(
    <div className="flex min-h-screen flex-col antialiased">
      {setup ? (
        <main className="flex min-h-screen flex-1 flex-col">
          <Suspense fallback={<div className="mx-auto w-full max-w-5xl px-6 py-16 text-sm text-label">Loading…</div>}>
            <Setup />
          </Suspense>
        </main>
      ) : <Landing />}
    </div>
  )
}
