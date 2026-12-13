import type { Metadata } from "next";
import { Public_Sans, Source_Serif_4 } from "next/font/google";
import "./globals.css";

// GT America is licensed. Public Sans (an American-gothic grotesk like GT America,
// variable weight so 460 works, plain zero) stands in for it. Source Serif 4
// italic covers the editorial blurbs on list items.
const sans = Public_Sans({
  variable: "--font-ui-sans",
  subsets: ["latin"],
  weight: "variable",
  style: ["normal", "italic"],
});

const serif = Source_Serif_4({
  variable: "--font-ui-serif",
  subsets: ["latin"],
  weight: "variable",
  style: ["italic"],
});

export const metadata: Metadata = {
  title: "Open Seats",
  description: "Spend Bilt points on local classes; help studios fill open seats.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col overflow-x-clip">{children}</body>
    </html>
  );
}
