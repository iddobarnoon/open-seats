import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createRoot } from "react-dom/client"
import { BrowserRouter, Link, NavLink, Outlet, Route, Routes, useLocation } from "react-router"
import { useEffect } from "react"
import { ApiProvider } from "./api/context.tsx"
import { ActivityProvider } from "./api/activity.tsx"
import { makeLiveApi } from "./api/live.ts"
import { useMe } from "./api/queries.ts"
import { points } from "./lib/format.ts"
import { Explore, ListingPage } from "./screens/Explore.tsx"
import { Agent } from "./screens/Agent.tsx"
import { Orders, OrderPage } from "./screens/Orders.tsx"
import { Account } from "./screens/Account.tsx"
import { Merchant } from "./screens/Merchant.tsx"
import "@fontsource-variable/inter/wght.css"
import "@fontsource/instrument-serif/latin-400.css"
import "@fontsource/instrument-serif/latin-400-italic.css"
import "./site.css"

function Shell() {
  const { pathname, hash } = useLocation()
  const me = useMe().data
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0)
  }, [pathname, hash])
  return (
    <>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header className="site-header">
        <div className="shell nav">
          <Link to="/" className="brand">
            <i aria-hidden="true" />
            Open Seats
          </Link>
          <nav aria-label="Member navigation">
            <NavLink end to="/">
              Explore
            </NavLink>
            <NavLink to="/agent">Seat agent</NavLink>
            <NavLink to="/orders">My seats</NavLink>
          </nav>
          <NavLink className="balance" to="/account">
            {me?.profile?.pointsBalance != null
              ? points(me.profile.pointsBalance)
              : me?.bilt.connected
                ? "Bilt account"
                : "Connect Bilt"}{" "}
            <span>↗</span>
          </NavLink>
        </div>
      </header>
      <main id="content" className="shell">
        <Outlet />
      </main>
      <footer className="shell">
        <Link to="/" className="footer-brand">
          Open Seats
        </Link>
        <span>{__FIXTURES__ ? "Fixture demo" : "Bilt staging demo"}</span>
        <Link to="/account">Account</Link>
        <Link to="/merchant">For merchants ↗</Link>
      </footer>
    </>
  )
}
const api = __FIXTURES__ ? (await import("./fixtures/api.ts")).makeFixturesApi() : makeLiveApi()
const fixtures = __FIXTURES__ ? await import("./fixtures/Pages.tsx") : null
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 }, mutations: { retry: false } } })
const mount = document.getElementById("root")
if (mount) {
  const root = createRoot(mount)
  import.meta.hot?.dispose(() => root.unmount())
  root.render(
    <QueryClientProvider client={queryClient}>
      <ApiProvider value={api}>
        <ActivityProvider>
          <BrowserRouter>
            <Routes>
              {fixtures && <Route path="/fixtures/live-view" element={<fixtures.FixtureLiveView />} />}
              <Route element={<Shell />}>
                <Route index element={<Explore />} />
                <Route path="listing/:id" element={<ListingPage />} />
                <Route path="orders" element={<Orders />} />
                <Route path="orders/:id" element={<OrderPage />} />
                <Route path="pay/:id" element={<OrderPage oneTap />} />
                <Route path="agent" element={<Agent />} />
                <Route path="account" element={<Account />} />
                <Route path="merchant" element={<Merchant />} />
                {fixtures && <Route path="/fixtures/bilt-checkout" element={<fixtures.FixtureCheckout />} />}
                <Route
                  path="*"
                  element={
                    <section className="empty">
                      <h1>Page not found</h1>
                      <Link to="/">Explore seats →</Link>
                    </section>
                  }
                />
              </Route>
            </Routes>
          </BrowserRouter>
        </ActivityProvider>
      </ApiProvider>
    </QueryClientProvider>
  )
}
