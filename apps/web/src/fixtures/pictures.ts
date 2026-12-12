/** A drawn "final screenshot" for fixtures mode, standing in for the image the real booker saves. */
const escapeXml = (value: string): string =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;")

export const screenshotDataUrl = (options: {
  readonly title: string
  readonly merchant: string
  readonly payment: boolean
}): string => {
  const title = escapeXml(options.title.length > 44 ? `${options.title.slice(0, 43)}…` : options.title)
  const merchant = escapeXml(options.merchant)
  const button = options.payment ? "Pay now" : "Register"
  const heading = options.payment ? "Payment" : "Your details"
  const rows = options.payment
    ? `<rect x="560" y="250" width="560" height="54" rx="8" fill="#fff" stroke="#d6d3cb"/><text x="580" y="284" font-size="19" fill="#9a968c">Card number</text>
       <rect x="560" y="322" width="270" height="54" rx="8" fill="#fff" stroke="#d6d3cb"/><text x="580" y="356" font-size="19" fill="#9a968c">MM / YY</text>
       <rect x="850" y="322" width="270" height="54" rx="8" fill="#fff" stroke="#d6d3cb"/><text x="870" y="356" font-size="19" fill="#9a968c">CVC</text>`
    : `<rect x="560" y="250" width="560" height="54" rx="8" fill="#fff" stroke="#d6d3cb"/><text x="580" y="284" font-size="19" fill="#22201b">Maya Okafor</text>
       <rect x="560" y="322" width="560" height="54" rx="8" fill="#fff" stroke="#d6d3cb"/><text x="580" y="356" font-size="19" fill="#22201b">maya@example.com</text>
       <rect x="560" y="398" width="22" height="22" rx="4" fill="#22201b"/><text x="596" y="416" font-size="17" fill="#55524a">I agree to the organiser's terms</text>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 800" font-family="Helvetica, Arial, sans-serif">
    <rect width="1280" height="800" fill="#f7f7f5"/>
    <rect width="1280" height="64" fill="#fff"/><rect y="64" width="1280" height="1" fill="#e4e2dc"/>
    <text x="64" y="41" font-size="20" font-weight="700" fill="#22201b">${merchant}</text>
    <text x="1216" y="41" font-size="16" fill="#77736a" text-anchor="end">Events   Help</text>
    <rect x="64" y="120" width="420" height="260" rx="12" fill="#e7e2d6"/>
    <circle cx="274" cy="250" r="70" fill="none" stroke="#b9b2a2" stroke-width="14"/>
    <text x="64" y="436" font-size="30" font-weight="700" fill="#22201b">${title}</text>
    <text x="64" y="472" font-size="18" fill="#77736a">Hosted by ${merchant}</text>
    <rect x="64" y="500" width="420" height="1" fill="#e4e2dc"/>
    <text x="64" y="540" font-size="18" fill="#55524a">1 × General admission</text>
    <text x="560" y="170" font-size="26" font-weight="700" fill="#22201b">${heading}</text>
    <text x="560" y="206" font-size="17" fill="#77736a">Step 2 of 2</text>
    ${rows}
    <rect x="560" y="470" width="560" height="60" rx="30" fill="#22201b"/>
    <text x="840" y="508" font-size="21" font-weight="700" fill="#fff" text-anchor="middle">${button}</text>
    <rect x="548" y="458" width="584" height="84" rx="42" fill="none" stroke="#d9481c" stroke-width="4" stroke-dasharray="10 8"/>
    <text x="840" y="580" font-size="17" fill="#d9481c" text-anchor="middle">The agent stopped here</text>
  </svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
