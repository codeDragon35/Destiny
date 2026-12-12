import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import ServiceWorker from "@/components/ServiceWorker";
import NavigationProgress from "@/components/NavigationProgress";
import { Overpass } from "next/font/google";
import "./globals.css";

// Route-map design system: Overpass, drawn from US highway signage, for
// everything. Headings use its heavy weights; one family keeps it legible.
const display = Overpass({
  subsets: ["latin"],
  variable: "--font-display",
});

const sans = Overpass({
  subsets: ["latin"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "Destiny",
  description: "Discover, plan, experience and remember your journey.",
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};

export const viewport: Viewport = { themeColor: "#123F7A" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
      <body>
        <ServiceWorker />
        {/* Reads the URL, so it needs its own Suspense boundary. */}
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
