import type { Metadata, Viewport } from "next";
import { Footer } from "./components/Footer";
import { SyncInit } from "./components/SyncInit";
import "./globals.css";

export const metadata: Metadata = {
  title: "JyutPlay — Playful Everyday Cantonese",
  description:
    "Learn real conversational Cantonese from English with playful exercises, interactive mini-dialogues, tone visuals, and voice practice for kids and adults.",
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFBF5" },
    { media: "(prefers-color-scheme: dark)", color: "#0B1120" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FFFBF5] font-sans text-stone-900 antialiased dark:bg-[#0B1120] dark:text-stone-100">
        <SyncInit />
        <div className="mx-auto w-full max-w-2xl px-4 py-3 sm:py-6">
          {children}
          <Footer />
        </div>
      </body>
    </html>
  );
}
