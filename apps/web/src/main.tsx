import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createRoot } from "react-dom/client"
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from "react-router"
import { Suspense, useEffect, useState } from "react"
import { ApiProvider } from "./api/context.tsx"
import { ActivityProvider } from "./api/activity.tsx"
import { makeLiveApi } from "./api/live.ts"
import { useMe } from "./api/queries.ts"
import { Navigation } from "./components/Navigation.tsx"
import { Onboarding } from "./screens/Onboarding.tsx"
import { Dashboard } from "./screens/Dashboard.tsx"
import { ListingPage } from "./screens/Listing.tsx"
import { Chat } from "./screens/Chat.tsx"
import { checkoutThread } from "./concierge/checkout.ts"
import { Concierge } from "./screens/Concierge.tsx"
import { Orders, OrderPage } from "./screens/Orders.tsx"
import { Account } from "./screens/Account.tsx"
import { Result } from "./shared.tsx"
import "./globals.css"


function Home({ skipped }: { skipped: boolean }) {
  const me = useMe()
  return <Result query={me}>{({ member }) =>
    member.preferences || skipped ? <Dashboard /> : <Navigate to="/onboarding" replace />
  }</Result>
}

function CheckoutReturn({ order, status }: { order: string; status: string }) {
  const me = useMe()
  if (me.isPending) return <p role="status">Checking order…</p>
  return me.data && checkoutThread(me.data.member.id, order)
    ? <Navigate to={"/chat?order=" + order + "&checkout=" + status} replace />
    : <OrderPage />
}

function App() {
  const { pathname, search, hash } = useLocation()
  const navigate = useNavigate()
  const [skipped, setSkipped] = useState(false)
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [pathname, hash])

  const order = pathname.match(/^\/orders\/([\w-]+)$/)?.[1]
  const checkout = new URLSearchParams(search).get("checkout")
  const returning = order && checkout && ["success", "expired", "cancel"].includes(checkout)
    ? <CheckoutReturn order={order} status={checkout} /> : null
  return <Routes>
    <Route path="/member-intro" element={<Navigate replace to="/onboarding" />} />
    <Route path="/onboarding" element={<Onboarding onSkip={() => {
      setSkipped(true)
      void navigate("/", { replace: true })
    }} />} />
    <Route path="/concierge" element={<main className="min-h-dvh px-4 pt-8 md:px-10"><Concierge /></main>} />
    <Route path="/chat" element={<Chat />} />
    <Route path="/desktop/chat" element={<Navigate replace to={"/chat" + search} />} />
    <Route path="/desktop/concierge" element={<Navigate replace to={"/concierge" + search + hash} />} />
    <Route path="/desktop/onboarding" element={<Navigate replace to="/onboarding" />} />
    <Route path="/desktop/experiences" element={<Navigate replace to="/desktop#explore" />} />
    <Route path="/experiences" element={<Navigate replace to="/desktop#explore" />} />
    <Route path="/agent" element={<Navigate replace to={"/concierge" + search + hash} />} />
    <Route element={<Navigation />}>
      <Route path="desktop" element={<Home skipped />} />
      <Route index element={<Home skipped={skipped} />} />
      <Route path="listing/:id" element={<ListingPage />} />
      <Route element={<main className="min-w-0 flex-1 px-4 pt-8 md:px-10"><Outlet /></main>}>
        <Route path="orders" element={<Orders />} />
        <Route path="orders/:id" element={returning ?? <OrderPage />} />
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
