import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lineup Lab · Magic Chess: Go Go lineup builder & scorer",
  description:
    "Build Magic Chess: Go Go lineups on a real 3×7 board, see every active synergy, score your board, find the strongest lineup for your level and export creator cards for TikTok.",
};

export const viewport: Viewport = {
  themeColor: "#0c0e13",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
