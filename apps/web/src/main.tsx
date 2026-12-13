import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createRoot } from "react-dom/client"
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from "react-router"
import { lazy, Suspense, useEffect, useState } from "react"
import { ApiProvider } from "./api/context.tsx"
import { ActivityProvider } from "./api/activity.tsx"
import { makeLiveApi } from "./api/live.ts"
import { useMe } from "./api/queries.ts"
import { Navigation } from "./components/Navigation.tsx"
import { Onboarding } from "./screens/Onboarding.tsx"
import { Dashboard } from "./screens/Dashboard.tsx"
import { ListingPage } from "./screens/Listing.tsx"
import { Chat } from "./screens/Chat.tsx"
import { Concierge } from "./screens/Concierge.tsx"
import { Orders, OrderPage } from "./screens/Orders.tsx"
import { Account } from "./screens/Account.tsx"
import { Result } from "./shared.tsx"
import "@fontsource-variable/geist/wght.css"
import "@fontsource-variable/geist-mono/wght.css"
import "@fontsource/ibm-plex-serif/latin-400-italic.css"
import "@fontsource/ibm-plex-serif/latin-500-italic.css"
import "./globals.css"

const Merchant = lazy(() => import("./screens/Merchant.tsx").then(m => ({ default: m.Merchant })))

function Home({ skipped }: { skipped: boolean }) {
  const me = useMe()
  return <Result query={me}>{({ member }) =>
    member.preferences || skipped ? <Dashboard /> : <Navigate to="/onboarding" replace />
  }</Result>
}

function App() {
  const { pathname, search, hash } = useLocation()
  const navigate = useNavigate()
  const [skipped, setSkipped] = useState(false)
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [pathname, hash])

  return <Routes>
    <Route path="/member-intro" element={<Navigate replace to="/onboarding" />} />
    <Route path="/onboarding" element={<Onboarding onSkip={() => {
      setSkipped(true)
      void navigate("/", { replace: true })
    }} />} />
    <Route path="/chat" element={<Chat />} />
    <Route path="/merchant" element={<Merchant />} />
    <Route path="/desktop/chat" element={<Navigate replace to={"/chat" + search} />} />
    <Route path="/desktop/concierge" element={<Navigate replace to={"/concierge" + search + hash} />} />
    <Route path="/desktop/onboarding" element={<Navigate replace to="/onboarding" />} />
    <Route path="/desktop/merchant" element={<Merchant />} />
    <Route path="/desktop/experiences" element={<Navigate replace to="/desktop#explore" />} />
    <Route path="/experiences" element={<Navigate replace to="/desktop#explore" />} />
    <Route path="/agent" element={<Navigate replace to={"/concierge" + search + hash} />} />
    <Route element={<Navigation />}>
      <Route path="desktop" element={<Home skipped />} />
      <Route index element={<Home skipped={skipped} />} />
      <Route path="listing/:id" element={<ListingPage />} />
      <Route element={<main className="min-w-0 flex-1 px-4 pt-8 md:px-10"><Outlet /></main>}>
        <Route path="concierge" element={<Concierge />} />
        <Route path="orders" element={<Orders />} />
        <Route path="orders/:id" element={<OrderPage />} />
        <Route path="pay/:id" element={<OrderPage oneTap />} />
        <Route path="account" element={<Account />} />
        {fixtures && <Route path="fixtures/live-view" element={<fixtures.FixtureLiveView />} />}
        {fixtures && <Route path="fixtures/bilt-checkout" element={<fixtures.FixtureCheckout />} />}
        <Route path="*" element={<div className="text-center"><h1>Page not found</h1><Link className="underline" to="/">Explore seats</Link></div>} />
      </Route>
    </Route>
  </Routes>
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
          <BrowserRouter><Suspense fallback={null}><App /></Suspense></BrowserRouter>
        </ActivityProvider>
      </ApiProvider>
    </QueryClientProvider>
  )
}
