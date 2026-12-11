import Link from "next/link";

export const metadata = { title: "Offline · Destiny" };

/** Served by the service worker when a page is requested with no connection and no saved copy. */
export default function OfflinePage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-paper px-6">
      <div className="max-w-md text-center">
        <p className="text-xs uppercase tracking-[0.18em] text-clay">No signal</p>
        <h1 className="mt-3 font-display text-4xl text-forest">This page isn&apos;t saved</h1>
        <p className="mt-4 text-neutral-700">
          Trips you&apos;ve opened, or saved with &ldquo;Save for offline&rdquo;, still work without
          a connection. This one will load once you&apos;re back in range.
        </p>
        <Link
          href="/trips"
          className="mt-8 inline-block rounded-md bg-clay px-6 py-2.5 font-display text-cream"
        >
          My trips
        </Link>
      </div>
    </main>
  );
}
