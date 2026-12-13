import type { Metadata } from "next";
import "./globals.css";

// SF Pro (the system face on Apple devices) everywhere, as on the onboarding screens; see --font-ui-sans in globals.css.

export const metadata: Metadata = {
  title: "Open Seats",
  description: "Spend Bilt points on local classes; help studios fill open seats.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col overflow-x-clip">{children}</body>
    </html>
  );
}
