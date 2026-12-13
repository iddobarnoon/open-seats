// Keep the merchant site's global typography and Tailwind theme isolated from the member app.
const path = window.location.pathname.replace(/\/+$/, "")
if (path === "/merchant-onboarding" || path === "/merchant-onboarding/setup") {
  const { mount } = await import("./merchant-onboarding/main.tsx")
  mount(path === "/merchant-onboarding/setup")
} else {
  await import("./main.tsx")
}
