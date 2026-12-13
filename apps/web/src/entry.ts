import "./netlify-badge.css"

// Keep the merchant site's global typography and Tailwind theme isolated from the member app.
const path = window.location.pathname.replace(/\/+$/, "")
if (path === "/merchant-onboarding" || path === "/merchant-onboarding/setup") {
  const { mount } = await import("./merchant-onboarding/main.tsx")
  mount(path === "/merchant-onboarding/setup")
} else if (path === "/merchant" || path === "/desktop/merchant" || path === "/partner" || path.startsWith("/partner/")) {
  const { mount } = await import("./partner/main.tsx")
  mount()
} else {
  await import("./main.tsx")
}
