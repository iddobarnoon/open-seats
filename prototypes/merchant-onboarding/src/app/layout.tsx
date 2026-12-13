import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Canela Trial (Commercial Type). Trial license: prototype use only.
const canela = localFont({
  variable: "--font-canela",
  src: [
    { path: "../fonts/Canela-Light-Trial.otf", weight: "300", style: "normal" },
    { path: "../fonts/Canela-LightItalic-Trial.otf", weight: "300", style: "italic" },
    { path: "../fonts/Canela-Regular-Trial.otf", weight: "400", style: "normal" },
    { path: "../fonts/Canela-RegularItalic-Trial.otf", weight: "400", style: "italic" },
    { path: "../fonts/Canela-Medium-Trial.otf", weight: "500", style: "normal" },
  ],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Open Seats™ for merchants · Bilt Neighborhood OS",
  description:
    "Fill last-minute empty seats with Bilt members who live a few blocks away.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${canela.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
