import Link from "next/link";
import GlobeShell from "@/components/GlobeShell";
import { listCountries } from "@/modules/destination/queries";

export const dynamic = "force-dynamic";

/**
 * Home. The promise stated plainly, shown as a real route — the planner's
 * actual output for a Delhi → Spiti → Shimla loop — beside the globe, with the
 * countries listed like a departure board.
 */
const SAMPLE = [
  { name: "Delhi", note: "Start" },
  { name: "Kaza", note: "Days 2–4, 3,650 m", leg: "13 h by car" },
  { name: "Shimla", note: "Days 5–6", leg: "9 h by car" },
  { name: "Delhi", note: "Home", leg: "6 h by car" },
];

export default async function HomePage() {
  const countries = await listCountries();
  const available = countries
    .filter((c) => c.lat !== null && c.lng !== null)
    .map((c) => ({ code: c.code, slug: c.slug, name: c.name, lat: c.lat!, lng: c.lng! }));
  const byPlaces = [...countries].sort((a, b) => (b.placeCount ?? 0) - (a.placeCount ?? 0));
  const lead = byPlaces[0];

  return (
    <main className="grid min-h-dvh bg-paper lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:py-16 xl:pl-[max(3rem,calc((100vw-1240px)/2))]">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-forest text-lg font-black text-white">
            D
          </span>
          <span className="text-xl font-extrabold text-forest">Destiny</span>
        </div>

        <h1 className="mt-10 max-w-[12ch] text-[clamp(2.75rem,6vw,5rem)] font-black leading-[0.95] tracking-[-0.035em] text-ink">
          Plan a trip you can actually travel.
        </h1>
        <p className="mt-6 max-w-[46ch] text-lg text-neutral-700">
          Destiny times every journey between your stops — mountain roads, trains, flights — so
          no day promises more than a day can hold. On the road it works without signal, and
          afterwards it turns what you saw into a passport.
        </p>

        {/* The signature: a real route, drawn the way every trip is. */}
        <ol className="mt-10 flex max-w-xl items-start" aria-label="Example route: Delhi, Kaza, Shimla, Delhi">
          {SAMPLE.map((s, i) => (
            <li key={i} className={`min-w-0 ${i < SAMPLE.length - 1 ? "flex-1" : ""}`}>
              <div className="relative flex h-6 items-center">
                <span
                  className={`z-10 shrink-0 rounded-full border-[3px] border-forest ${
                    i === 0 || i === SAMPLE.length - 1 ? "h-4 w-4 bg-paper" : "h-6 w-6 bg-clay"
                  }`}
                />
                {i < SAMPLE.length - 1 && (
                  <span className="relative h-[5px] flex-1 bg-forest">
                    <span className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap text-xs font-semibold text-clay">
                      {SAMPLE[i + 1].leg}
                    </span>
                  </span>
                )}
              </div>
              <p className="mt-2 font-extrabold leading-tight text-forest">{s.name}</p>
              <p className="hidden text-xs text-neutral-600 sm:block">{s.note}</p>
            </li>
          ))}
        </ol>

        <div className="mt-10 flex flex-wrap items-center gap-3">
          {lead && (
            <Link
              href={`/country/${lead.slug}/plan`}
              className="rounded-md bg-clay px-6 py-3 text-base font-bold text-white shadow-md transition hover:bg-accent-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
            >
              Plan a trip in {lead.name}
            </Link>
          )}
          <Link
            href="/explore"
            className="rounded-md border-2 border-forest px-6 py-2.5 text-base font-bold text-forest transition hover:bg-forest hover:text-white"
          >
            Explore the map
          </Link>
        </div>

        {/* Departure board: where the guide can take you, and how far it reaches. */}
        <div className="mt-12 max-w-xl">
          <h2 className="text-sm font-bold text-neutral-700">Where we can take you</h2>
          <ul className="mt-2 divide-y divide-ink/10 border-y border-ink/10">
            {byPlaces.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/country/${c.slug}`}
                  className="group flex items-baseline justify-between gap-4 py-3 transition hover:bg-surface/60"
                >
                  <span className="text-lg font-extrabold text-ink group-hover:text-forest">
                    {c.name}
                  </span>
                  <span className="text-sm tabular-nums text-neutral-600">
                    {(c.placeCount ?? 0).toLocaleString("en-IN")} places
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="relative min-h-[420px] bg-forest lg:min-h-dvh">
        <div className="absolute inset-0">
          <GlobeShell available={available} />
        </div>
        <p className="pointer-events-none absolute bottom-5 left-0 right-0 text-center text-sm text-white/75">
          Countries in white are mapped — click one to explore it.
        </p>
      </section>
    </main>
  );
}
