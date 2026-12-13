
/* Open Seats is a phone app (Kaya, Dec 12: "this is a mobile app so please change UI to fit mobile app"). On a
   laptop every screen sits in a 390 × 844 phone frame with a status bar; on a phone it fills the screen. The frame
   is a column: the screen scrolls inside it and sticky bars (the composer) stick to the bottom of the scroll area.
   No tab bar: the app is the concierge chat (Kaya, Dec 12: "we only need to figure out ai ui specifically for
   chat"); Explore, Watches and My seats are parked, still at their addresses. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-stage">
      <div className="app-frame">
        <div className="app-status" aria-hidden="true">
          <span>9:41</span>
          <span className="flex items-center gap-1.5">
            <svg viewBox="0 0 18 12" className="h-3 w-[18px]"><path fill="currentColor" d="M1 9h2v3H1zM5 7h2v5H5zM9 4h2v8H9zM13 1h2v11h-2z" /></svg>
            <svg viewBox="0 0 16 12" className="h-3 w-4"><path fill="currentColor" d="M8 2.5c2.3 0 4.4.9 6 2.4l1.1-1.2A10 10 0 0 0 8 1 10 10 0 0 0 .9 3.7L2 4.9a8.4 8.4 0 0 1 6-2.4Zm0 3.2c1.4 0 2.7.5 3.7 1.4l1.1-1.2A7 7 0 0 0 8 4.2 7 7 0 0 0 3.2 6l1.1 1.1A5.4 5.4 0 0 1 8 5.7Zm0 3.2c.6 0 1.1.2 1.5.6L8 11 6.5 9.5c.4-.4.9-.6 1.5-.6Z" /></svg>
            <span className="relative inline-block h-[11px] w-[22px] rounded-[3px] border border-current p-[1px]"><span className="block h-full w-[75%] rounded-[1px] bg-current" /></span>
          </span>
        </div>
        <main id="main" className="app-scroll">
          {children}
        </main>
      </div>
    </div>
  );
}
