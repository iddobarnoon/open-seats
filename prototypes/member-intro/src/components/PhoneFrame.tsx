import type { ReactNode } from "react";

/**
 * An iPhone-sized frame (390 x 844, shorter if the window is) so the member screens preview at phone size on a laptop.
 * On a real phone the frame drops away and the screen fills the viewport.
 */
export default function PhoneFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-surface sm:py-10">
      <div className="relative h-dvh w-full overflow-hidden bg-background sm:h-[min(844px,calc(100dvh-80px))] sm:w-[390px] sm:rounded-[48px] sm:shadow-[0_0_0_10px_#0a0a0b,0_30px_80px_rgba(0,0,0,0.25)]">
        {children}
      </div>
    </div>
  );
}
