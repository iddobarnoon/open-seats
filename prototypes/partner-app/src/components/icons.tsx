/** Solid 24px glyphs in the style of Bilt's member app. Decorative unless labelled. */
type P = { className?: string; size?: number };
const S = ({ size = 22, className = "", children }: P & { children: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>{children}</svg>
);

export const IconPin = (p: P) => <S {...p}><path d="M12 2a7.5 7.5 0 0 0-7.5 7.5c0 5.3 6.4 11.6 6.7 11.9a1.1 1.1 0 0 0 1.6 0c.3-.3 6.7-6.6 6.7-11.9A7.5 7.5 0 0 0 12 2Zm0 10.2a2.7 2.7 0 1 1 0-5.4 2.7 2.7 0 0 1 0 5.4Z" /></S>;
export const IconHome = (p: P) => <S {...p}><path d="M11.3 2.8a1.1 1.1 0 0 1 1.4 0l8.4 7a1 1 0 0 1-.6 1.8H19V20a1 1 0 0 1-1 1h-3.5v-5.5h-5V21H6a1 1 0 0 1-1-1v-8.4H3.5a1 1 0 0 1-.6-1.8l8.4-7Z" /></S>;
export const IconMap = (p: P) => <S {...p}><path d="M8.5 3.2v15.6l-4.9 2A1.1 1.1 0 0 1 2 19.8V6a1.1 1.1 0 0 1 .7-1l5.8-1.8Zm1.8 0 4.9 2v15.6l-4.9-2V3.2Zm6.7 2 4.9-2A1.1 1.1 0 0 1 23 4.2V18a1.1 1.1 0 0 1-.7 1L17 20.8V5.2Z" /></S>;
export const IconBell = (p: P) => <S {...p}><path d="M12 4a1.3 1.3 0 0 0-1.3 1.3v.5A8 8 0 0 0 4 13.7V16h16v-2.3a8 8 0 0 0-6.7-7.9v-.5A1.3 1.3 0 0 0 12 4ZM2.5 17.5a1 1 0 0 0 0 2h19a1 1 0 1 0 0-2h-19Z" /></S>;
export const IconCard = (p: P) => <S {...p}><path d="M2 7a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v1H2V7Zm0 3.5h20V17a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-6.5Zm13 4.2a1 1 0 0 0 0 2h3a1 1 0 1 0 0-2h-3Z" /></S>;
export const IconStore = (p: P) => <S {...p}><path d="M4 3h16l1.5 5.5a3 3 0 0 1-5.5 2 3 3 0 0 1-4 0 3 3 0 0 1-4 0 3 3 0 0 1-5.5-2L4 3Zm0 9.6V20a1 1 0 0 0 1 1h5v-5h4v5h5a1 1 0 0 0 1-1v-7.4a5 5 0 0 1-4-.8 5 5 0 0 1-4 .9 5 5 0 0 1-4-.9 5 5 0 0 1-4 .8Z" /></S>;
export const IconCalendar = (p: P) => <S {...p}><path d="M8 2a1 1 0 0 1 1 1v1h6V3a1 1 0 1 1 2 0v1h1a3 3 0 0 1 3 3v1H3V7a3 3 0 0 1 3-3h1V3a1 1 0 0 1 1-1ZM3 10h18v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-8Zm4 3v2h2v-2H7Zm4 0v2h2v-2h-2Zm4 0v2h2v-2h-2Z" /></S>;
export const IconPlus = (p: P) => <S {...p}><path d="M12 4a1.2 1.2 0 0 1 1.2 1.2v5.6h5.6a1.2 1.2 0 1 1 0 2.4h-5.6v5.6a1.2 1.2 0 1 1-2.4 0v-5.6H5.2a1.2 1.2 0 1 1 0-2.4h5.6V5.2A1.2 1.2 0 0 1 12 4Z" /></S>;
export const IconMic = (p: P) => <S {...p}><path d="M12 2a3.5 3.5 0 0 0-3.5 3.5v6a3.5 3.5 0 0 0 7 0v-6A3.5 3.5 0 0 0 12 2ZM6 11a1 1 0 1 0-2 0 8 8 0 0 0 7 7.9V21a1 1 0 1 0 2 0v-2.1a8 8 0 0 0 7-7.9 1 1 0 1 0-2 0 6 6 0 0 1-12 0Z" /></S>;
export const IconSearch = (p: P) => <S {...p}><path d="M10.5 3a7.5 7.5 0 0 1 6 12l4.2 4.3a1.1 1.1 0 0 1-1.5 1.5L15 16.5A7.5 7.5 0 1 1 10.5 3Zm0 2.2a5.3 5.3 0 1 0 0 10.6 5.3 5.3 0 0 0 0-10.6Z" /></S>;
export const IconClose = (p: P) => <S {...p}><path d="M5.3 5.3a1.1 1.1 0 0 1 1.6 0L12 10.4l5.1-5.1a1.1 1.1 0 1 1 1.6 1.6L13.6 12l5.1 5.1a1.1 1.1 0 0 1-1.6 1.6L12 13.6l-5.1 5.1a1.1 1.1 0 0 1-1.6-1.6l5.1-5.1-5.1-5.1a1.1 1.1 0 0 1 0-1.6Z" /></S>;
export const IconChevron = ({ dir = "right", ...p }: P & { dir?: "left" | "right" }) => <S {...p}><path transform={dir === "left" ? "rotate(180 12 12)" : undefined} d="M9.3 5.3a1.1 1.1 0 0 1 1.6 0l5.9 5.9a1.1 1.1 0 0 1 0 1.6l-5.9 5.9a1.1 1.1 0 0 1-1.6-1.6l5.1-5.1-5.1-5.1a1.1 1.1 0 0 1 0-1.6Z" /></S>;
export const IconArrowUpRight = (p: P) => <S {...p}><path d="M7.5 6.3h9.1a1.1 1.1 0 0 1 1.1 1.1v9.1a1.1 1.1 0 1 1-2.2 0v-6.4l-8 8a1.1 1.1 0 0 1-1.6-1.6l8-8H7.5a1.1 1.1 0 1 1 0-2.2Z" /></S>;
export const IconEdit = (p: P) => <S {...p}><path d="M17.7 2.9a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8l-9.4 9.4-4 1.2 1.2-4 8.8-10ZM4 5h7a1 1 0 1 1 0 2H5v12h12v-6a1 1 0 1 1 2 0v7a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" /></S>;
export const IconThumb = ({ down, ...p }: P & { down?: boolean }) => (
  <svg width={p.size ?? 18} height={p.size ?? 18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden className={p.className}>
    <path transform={down ? "rotate(180 12 12)" : undefined} strokeLinejoin="round" d="M7 10v10H4V10h3Zm0 0 4-7a2 2 0 0 1 2.7 2.2L13 9h5.6a2 2 0 0 1 2 2.4l-1.4 7A2 2 0 0 1 17.2 20H7" />
  </svg>
);

/** Category glyphs, used on map pins and service tiles (white on the pin color). */
export function CategoryGlyph({ category, size = 14 }: { category: string; size?: number }) {
  const d: Record<string, string> = {
    fitness: "M3 9h2V7a1 1 0 0 1 2 0v10a1 1 0 0 1-2 0v-2H3a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1Zm16-2a1 1 0 0 1 2 0v2h0a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1v2a1 1 0 0 1-2 0V7ZM9 6a1 1 0 0 1 1 1v4h4V7a1 1 0 1 1 2 0v10a1 1 0 1 1-2 0v-4h-4v4a1 1 0 1 1-2 0V7a1 1 0 0 1 1-1Z",
    pottery: "M8 3h8a1 1 0 0 1 0 2h-.6c-.2 1 .3 1.9 1.3 2.8A7 7 0 0 1 19 13c0 4.4-3.2 8-7 8s-7-3.6-7-8a7 7 0 0 1 2.3-5.2c1-.9 1.5-1.8 1.3-2.8H8a1 1 0 1 1 0-2Z",
    printmaking: "M5 3h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-6v2h1a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h1v-3a1 1 0 0 1 1-1h6V5H5v2a1 1 0 1 1-2 0V5a2 2 0 0 1 2-2Z",
    tufting: "M12 2c.6 0 1 .4 1 1v6.3l4.5-4.5a1 1 0 1 1 1.4 1.4L14.7 10.5H21a1 1 0 1 1 0 2h-6.3l4.5 4.5a1 1 0 0 1-1.4 1.4L13 13.7V21a1 1 0 1 1-2 0v-7.3l-4.5 4.5a1 1 0 0 1-1.4-1.4l4.5-4.5H3a1 1 0 1 1 0-2h6.6L5.1 6.2a1 1 0 0 1 1.4-1.4L11 9.3V3c0-.6.4-1 1-1Z",
    cooking: "M7 2a1 1 0 0 1 1 1v5h1V3a1 1 0 1 1 2 0v6a3 3 0 0 1-2 2.8V21a1 1 0 1 1-2 0v-9.2A3 3 0 0 1 5 9V3a1 1 0 0 1 2 0v5h0V3a1 1 0 0 1 0-1Zm10 0c1.7 0 3 2.5 3 6.5 0 2-.8 3.4-2 3.9V21a1 1 0 1 1-2 0V3a1 1 0 0 1 1-1Z",
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d={d[category] ?? d.fitness} /></svg>;
}
export const IconChart = (p: P) => <S {...p}><path d="M4 3a1 1 0 0 1 1 1v15h15a1 1 0 1 1 0 2H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm4 9a1 1 0 0 1 1 1v3a1 1 0 1 1-2 0v-3a1 1 0 0 1 1-1Zm4-4a1 1 0 0 1 1 1v7a1 1 0 1 1-2 0V9a1 1 0 0 1 1-1Zm4-3a1 1 0 0 1 1 1v10a1 1 0 1 1-2 0V6a1 1 0 0 1 1-1Z" /></S>;
export const IconUser = (p: P) => <S {...p}><path d="M12 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 12c4.4 0 8 2.2 8 5v1a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-1c0-2.8 3.6-5 8-5Z" /></S>;
export const IconMessage = (p: P) => <S {...p}><path d="M5 3h14a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-6.6l-4.8 3.6A1 1 0 0 1 6 20.8V18H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm2 5.5a1 1 0 0 0 0 2h10a1 1 0 1 0 0-2H7Zm0 4a1 1 0 1 0 0 2h6a1 1 0 1 0 0-2H7Z" /></S>;
export const IconSpark = (p: P) => <S {...p}><path d="M12 2c.5 0 .9.3 1 .8l1.3 4.6a3 3 0 0 0 2.1 2.1l4.6 1.3a1 1 0 0 1 0 2l-4.6 1.3a3 3 0 0 0-2.1 2.1L13 20.8a1 1 0 0 1-2 0l-1.3-4.6a3 3 0 0 0-2.1-2.1L3 12.8a1 1 0 0 1 0-2l4.6-1.3a3 3 0 0 0 2.1-2.1L11 2.8c.1-.5.5-.8 1-.8Z" /></S>;
export const IconBolt = (p: P) => <S {...p}><path d="M13.6 2.2a.9.9 0 0 1 .9 1.1L13.2 9.5h5.9a.9.9 0 0 1 .7 1.5l-8.6 10.6a.9.9 0 0 1-1.6-.8l1.3-6.3H5a.9.9 0 0 1-.7-1.5l8.6-10.6a.9.9 0 0 1 .7-.2z" /></S>;
export const IconMail = (p: P) => <S {...p}><path d="M2 7a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V7zm3.2-.9 6.2 4.8a1 1 0 0 0 1.2 0l6.2-4.8A1 1 0 0 0 19 6H5a1 1 0 0 0 .2.1z" /></S>;
export const IconCamera = (p: P) => <S {...p}><path d="M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zm5 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm5.5-2a1 1 0 1 0 0 2 1 1 0 0 0 0-2z" /></S>;
export const IconTag = (p: P) => <S {...p}><path fillRule="evenodd" d="M3 4.2A1.2 1.2 0 0 1 4.2 3h7.1a2 2 0 0 1 1.4.6l7.7 7.7a2 2 0 0 1 0 2.8l-6.8 6.8a2 2 0 0 1-2.8 0l-7.7-7.7a2 2 0 0 1-.6-1.4V4.2ZM8 9.6a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2Z" /></S>;
export const IconPulse = (p: P) => <S {...p}><path d="M9 3a1 1 0 0 1 .95.68L14.9 18.2l2.2-6.53A1 1 0 0 1 18.05 11H21a1 1 0 1 1 0 2h-2.23l-2.82 8.32a1 1 0 0 1-1.9-.01L9.1 6.8l-2.2 6.53A1 1 0 0 1 5.95 14H3a1 1 0 1 1 0-2h2.23l2.82-8.32A1 1 0 0 1 9 3Z" /></S>;
export const IconUsers = (p: P) => <S {...p}><path d="M9 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8Zm8 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM9 13c3.9 0 7 1.9 7 4.3V19a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-1.7C2 14.9 5.1 13 9 13Zm8.6.1c2.6.3 4.4 1.7 4.4 3.5V19a1 1 0 0 1-1 1h-3.3a2 2 0 0 0 .3-1v-1.7c0-1.6-.6-3-1.7-4h1.3Z" /></S>;
