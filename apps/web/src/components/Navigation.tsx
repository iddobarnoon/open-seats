import { Link, NavLink, Outlet, useLocation } from "react-router"
import { useState } from "react"
import { useMe } from "../api/queries.ts"
import { Icon, RoundBtn, Wordmark } from "./Shell.tsx"

const NAV = [
  ["pin", "Neighborhood", "/desktop"], ["home", "My Home", "/account"],
  ["plane", "Travel", "/chat?q=Travel"], ["rewards", "Rewards", "/account"], ["wallet", "Wallet", "/orders"]
] as const

export function Navigation() {
  const [expanded, setExpanded] = useState(false)
  const {pathname} = useLocation()
  const navOpen = pathname === "/concierge" || expanded
  const {data} = useMe()
  const initials = (data?.profile?.displayName || data?.member.displayName || "").split(/\s+/).map(word => word[0]).join("").slice(0,2).toUpperCase()
  return <div className="mx-auto flex min-h-dvh w-full max-w-[1512px] flex-col md:flex-row">
        <aside className={`sticky top-0 hidden md:flex h-screen shrink-0 flex-col justify-between self-start overflow-hidden px-[18px] pb-8 pt-7 transition-[width] duration-[420ms] ease-[cubic-bezier(0.32,0.72,0,1)] will-change-[width] ${navOpen ? "w-[245px]" : "w-[84px]"}`}>

          <div>
            {pathname === "/concierge" ? <div className="pl-2.5"><Wordmark /></div> : <>
            <div className="relative h-12">
              <span aria-label="Bilt" className={`absolute left-0 top-0 grid size-12 place-items-center transition-opacity duration-200 ${navOpen ? "opacity-0" : "opacity-100 delay-150"}`}><svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M2.5 2.5h15v15h-15zM2.5 7.5h15M2.5 12.5h15M10 2.5v5M6.5 7.5v5M13.5 7.5v5M10 12.5v5" /></svg></span>
              <span aria-hidden={!navOpen} className={`absolute left-3 top-0 flex h-12 items-center whitespace-nowrap transition-[opacity,transform] duration-300 ${navOpen ? "translate-x-0 opacity-100 delay-100" : "-translate-x-2 opacity-0"}`}><Wordmark /></span>
            </div>
            <button onClick={() => setExpanded(!expanded)} aria-label={navOpen ? "Collapse sidebar" : "Expand sidebar"} title={navOpen ? "Collapse" : "Expand"} className="mt-4 grid size-12 place-items-center rounded-full text-[#6b6b6b] outline-none transition-colors hover:bg-[#f0f0f0] hover:text-[#000a14] focus:outline-none">
              <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><rect x="2.5" y="3.5" width="15" height="13" rx="2.5" /><path d="M7.5 3.5v13" /><path d="M11 8l2 2-2 2" className={`origin-[12px_10px] transition-transform duration-[420ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${navOpen ? "rotate-180" : ""}`} /></svg>
            </button></>}
            <nav className={pathname === "/concierge" ? "mt-[150px] flex flex-col" : "mt-[90px] flex flex-col"}>
              {NAV.map(([icon, label, to]) => (
                <NavLink key={label} to={to} aria-label={label} title={navOpen ? undefined : label} className={`flex h-[52px] items-center whitespace-nowrap rounded-full text-[15px] font-medium transition-colors hover:bg-[#f8f8f8] ${label === "Neighborhood" && (pathname === "/" || pathname === "/desktop") ? "text-[#000a14]" : "text-[#6b6b6b] hover:text-[#000a14]"}`}>
                  <span className="grid size-12 shrink-0 place-items-center"><Icon name={icon} /></span>
                  <span className={`pl-0.5 transition-[opacity,transform] duration-300 ${navOpen ? "translate-x-0 opacity-100 delay-100" : "-translate-x-2 opacity-0"}`} aria-hidden={!navOpen}>{label}</span>
                </NavLink>
              ))}
              {pathname === "/concierge" && <span className="flex h-[52px] items-center gap-2.5 pl-2.5 text-[15px] font-medium"><Icon name="bell" />Your concierge</span>}
            </nav>
          </div>
          <div className="flex flex-col gap-2">
            {pathname !== "/concierge" && <>
              <RoundBtn icon="cal" label="Calendar" size={48} href="/orders" />
              <RoundBtn icon="map" label="Map" size={48} href="/desktop#location" />
            </>}
            <Link to="/account" aria-label="Your account" className="grid size-12 place-items-center rounded-full bg-[#f0f0f0] text-[17px] font-semibold">{initials}</Link>
          </div>
        </aside>
    <nav className="flex shrink-0 items-center justify-between px-4 py-3 md:hidden" aria-label="Main">
      <Link to="/" aria-label="Neighborhood"><Wordmark /></Link>
      {NAV.slice(1).map(([icon,label,to]) => <RoundBtn key={label} icon={icon} label={label} href={to} size={38} />)}
      <RoundBtn icon="bell" label="Your concierge" size={38} href="/concierge" />
    </nav>
    <Outlet />
  </div>
}
