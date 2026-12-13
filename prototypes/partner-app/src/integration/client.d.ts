import type { ComponentType } from "react"
export type Tab = "home" | "reports" | "crm" | "marketing" | "open-seats" | "concierge" | "demand" | "guests"
export type PartnerProps = { studioId: string; tab: Tab; focus?: string }
declare const PartnerApp: ComponentType<PartnerProps>
export default PartnerApp
