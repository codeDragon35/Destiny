import Link from "next/link";

const TABS = [
  { key: "itinerary", label: "Itinerary", path: "" },
  { key: "today", label: "Today", path: "/today" },
  { key: "guide", label: "Guide", path: "/guide" },
  { key: "collect", label: "Tick off", path: "/collect" },
  { key: "passport", label: "Passport", path: "/passport" },
] as const;

export type TripTab = (typeof TABS)[number]["key"];

/**
 * The five pages of one trip, one tap apart, with a way back to all trips.
 * Sticky under the hero so it is there wherever the page is scrolled.
 * `editable` hides "Tick off" from people who can only read the trip.
 */
export default function TripNav({
  slug,
  current,
  editable = true,
}: {
  slug: string;
  current: TripTab;
  editable?: boolean;
}) {
  const tabs = TABS.filter((t) => editable || t.key !== "collect");
  return (
    <nav
      aria-label="This trip"
      className="sticky top-0 z-30 border-b border-ink/10 bg-paper/95 backdrop-blur print:hidden"
    >
      <div className="mx-auto flex max-w-5xl items-center gap-1 overflow-x-auto px-4 sm:px-8">
        <Link
          href="/trips"
          className="mr-2 shrink-0 whitespace-nowrap py-3 pr-3 text-sm font-semibold text-neutral-600 hover:text-forest"
        >
          <span aria-hidden>←</span> My trips
        </Link>
        {tabs.map((t) => {
          const active = t.key === current;
          return (
            <Link
              key={t.key}
              href={`/trip/${slug}${t.path}`}
              aria-current={active ? "page" : undefined}
              className={`shrink-0 whitespace-nowrap border-b-[3px] px-3 py-3 text-sm font-bold transition ${
                active
                  ? "border-clay text-ink"
                  : "border-transparent text-neutral-600 hover:border-forest/30 hover:text-forest"
              }`}
            >
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
