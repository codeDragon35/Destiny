import type { Metadata, Viewport } from "next";
import ServiceWorker from "@/components/ServiceWorker";
import { Caprasimo, Figtree } from "next/font/google";
import "./globals.css";

// Organic design system: Caprasimo display for headings, Figtree for body.
const display = Caprasimo({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-display",
});

const sans = Figtree({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "Destiny",
  description: "Discover, plan, experience and remember your journey.",
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};

export const viewport: Viewport = { themeColor: "#173F35" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
      <body>
        <ServiceWorker />
        {children}
      </body>
    </html>
  );
}
