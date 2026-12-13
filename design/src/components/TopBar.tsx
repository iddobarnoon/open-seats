import Link from "next/link";

/* iOS-style screen top: a large title, an optional line under it, and the points pill (the account link). */
export default function TopBar({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <header className="flex flex-col gap-1 px-5 pb-3 pt-3">
      <div className="flex items-center justify-between">
        <h1 className="text-[32px] font-semibold leading-[1.1] tracking-[-0.03em]">{title}</h1>
        {right ?? (
          <Link href="/account" className="rounded-full bg-soft px-3 py-1.5 text-[12.5px] font-medium text-ink-2">
            12,480 pts
          </Link>
        )}
      </div>
      {sub && <p className="text-[14.5px] leading-[1.4] text-ink-2">{sub}</p>}
    </header>
  );
}
