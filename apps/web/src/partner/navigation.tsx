import type { ComponentProps } from "react"
import { Link, useLocation, useNavigate } from "react-router"

// Leaving this shell requires a document navigation to load the member theme.
export default function PartnerLink({ href, ...props }: ComponentProps<"a"> & { href: string }) {
  return href.startsWith("/partner")
    ? <Link to={href} {...props} />
    : <a href={href} {...props} />
}

export const usePathname = () => useLocation().pathname
export function useRouter() {
  const navigate = useNavigate()
  return { push: (href: string) => { void navigate(href) } }
}
