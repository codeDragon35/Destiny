import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import TripNav from "@/components/TripNav";
import { notFound } from "next/navigation";
import Reveal from "@/components/Reveal";
import { kindOf } from "@/components/CollectibleBadge";
import { getTripBySlug } from "@/modules/trip/queries";
import { collectiblesByPlaceIds, type Collectible } from "@/modules/souvenir/queries";
import { getProgress } from "@/modules/passport/queries";
import { listMemories } from "@/modules/passport/memories";
import {
  regionsForPlaces,
  placeLocations,
  regionsForCities,
  tripPlaceOptions,
} from "@/modules/trip/queries";
import PassportActions from "@/components/PassportActions";
import PassportBook, { type Leaf } from "@/components/PassportBook";
import { pageStyleFor } from "@/lib/page-style";
import { auth } from "@/auth";
import { getPhoto } from "@/modules/media/wikimedia";
import { listCitiesForCountry, getCountryBySlug } from "@/modules/destination/queries";
import RouteMap from "@/components/RouteMap";
import Sparkles from "@/components/Sparkles";

export const dynamic = "force-dynamic";

type CityChapter = {
  cityName: string;
  places: { id: string; name: string; kind: string; summary: string | null }[];
  collectibles: Collectible[];
};

type PlacePhoto = { url: string } | null;

/**
 * Places per leaf. Two large cards and their captions is about what fits a
 * passport page at the size the book renders; more and the leaf scrolls past
 * the booklet around it.
 */
const PLACES_PER_LEAF = 2;

export default async function PassportPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const trip = await getTripBySlug(slug);
  if (!trip) notFound();

  const days = trip.plan.days ?? [];
  // The book records where the traveller went, which is not only what the
  // planner scheduled: a full-day travel leg leaves its destination unplanned,
  // and someone who reached Spiti should see Spiti in their passport.
  const placeIds = [
    ...new Set([
      ...days.flatMap((d) => d.places.map((p) => p.id)),
      ...(trip.placeIds ?? []),
    ]),
  ];
  const session = await auth();
  const [collectibles, progress, memories, options] = await Promise.all([
    collectiblesByPlaceIds(placeIds),
    getProgress(trip.id),
    listMemories(trip.id),
    tripPlaceOptions(placeIds),
  ]);

  // One chapter per city, in itinerary order where there is one.
  const chapters = new Map<string, CityChapter>();
  for (const day of days) {
    if (day.places.length === 0) continue;
    if (!chapters.has(day.cityName)) {
      chapters.set(day.cityName, { cityName: day.cityName, places: [], collectibles: [] });
    }
  }
  for (const place of options) {
    const chapter = chapters.get(place.cityName) ?? {
      cityName: place.cityName,
      places: [],
      collectibles: [],
    };
    if (!chapter.places.some((p) => p.id === place.id)) {
      chapter.places.push({
        id: place.id,
        name: place.name,
        kind: place.kind,
        summary: place.summary,
      });
      chapter.collectibles.push(...(collectibles.get(place.id) ?? []));
    }
    chapters.set(place.cityName, chapter);
  }

  for (const [name, chapter] of [...chapters.entries()]) {
    if (chapter.places.length === 0) chapters.delete(name);
  }

  // Photos for every place in the book, plus city coordinates for the route map.
  const country = await getCountryBySlug(trip.countrySlug);
  const cityRows = country ? await listCitiesForCountry(country.id) : [];
  const cityByName = new Map(cityRows.map((c) => [c.name, c]));

  const allPlaces = [...chapters.values()].flatMap((c) => c.places);
  const photoList = await Promise.all(
    allPlaces.map((p) =>
      getPhoto("places", p.id, p.name, null).catch(() => null),
    ),
  );
  const photos = new Map<string, PlacePhoto>(
    allPlaces.map((p, i) => [p.id, photoList[i]]),
  );

  const stops = [...chapters.values()].flatMap((chapter) => {
    const city = cityByName.get(chapter.cityName);
    if (!city) return [];
    return [{
      name: chapter.cityName,
      lat: city.lat,
      lng: city.lng,
      visited: chapter.places.some((p) => progress.places.has(p.id)),
    }];
  });

  const regionByPlace = await regionsForPlaces(placeIds);
  // The tier word ("state", "union territory") so a page says the right thing.
  const locations = await placeLocations(placeIds);
  // Keyed by city as well, so a region resolves even for a city whose places
  // were not planned — a place-only lookup printed "India · region" for Kaza.
  const regionByCity = country
    ? await regionsForCities(country.id, [...chapters.keys()])
    : new Map();
  const kindOfRegion = (region: string) => {
    for (const loc of locations.values()) {
      if (loc.regionName === region && loc.regionKind) return loc.regionKind;
    }
    for (const loc of regionByCity.values()) {
      if (loc.regionName === region && loc.regionKind) return loc.regionKind;
    }
    return "region";
  };
  // A trip scoped to one or two states should say so rather than naming the country.
  const regionNames = [...new Set([...regionByPlace.values()])];
  const scopeLabel =
    regionNames.length > 0 && regionNames.length <= 2
      ? regionNames.join(" & ")
      : trip.countryName;

  // Chapters group under their state, so a two-state trip reads as two sections.
  const sections = new Map<string, CityChapter[]>();
  for (const chapter of chapters.values()) {
    const placeId = chapter.places[0]?.id;
    const region =
      (placeId && regionByPlace.get(placeId)) ||
      regionByCity.get(chapter.cityName)?.regionName ||
      trip.countryName;
    const list = sections.get(region) ?? [];
    list.push(chapter);
    sections.set(region, list);
  }

  const allCollectibles = [...chapters.values()].flatMap((c) => c.collectibles);
  const visited = progress.places.size;
  const collected = progress.collectibles.size;
  const year = new Date().getFullYear();
  const holder = session?.user?.email?.split("@")[0] ?? "traveller";
  // A passport names its issuing country and the region within it as separate
  // fields. "My Meghalaya Journey" alone loses the country; the cover says both.
  const regionLine =
    regionNames.length > 0 && regionNames.length <= 3 ? regionNames.join(" · ") : null;
  const regionWord = regionNames.length === 1 ? "State" : "States";
  const passportNo = `${trip.countrySlug.slice(0, 2).toUpperCase()}-${trip.slug
    .slice(0, 4)
    .toUpperCase()}`;

  // The cover: forest board, embossed arms, the holder's details, and the
  // machine-readable strip a real data page carries along its foot.
  const cover = (
    <div className="passport-cover relative overflow-hidden rounded-[0.35rem] bg-forest px-7 py-10 text-cream sm:px-12 sm:py-14">
      <Sparkles />
      {/* The gilt rule inset from the board edge, as on a passport cover. */}
      <span className="pointer-events-none absolute inset-3 rounded-[0.2rem] border border-clay/35" />
      <div className="relative text-center">
        <p className="font-display text-sm uppercase tracking-[0.42em] text-cream/80 sm:text-base">
          {trip.countryName}
        </p>
        {regionLine && (
          <p className="mt-2 text-[10px] uppercase tracking-[0.32em] text-clay/90">
            {regionLine}
          </p>
        )}

        <span
          aria-hidden
          className="mx-auto mt-7 flex h-20 w-20 items-center justify-center rounded-full border border-clay/50 text-3xl text-clay"
        >
          ✦
        </span>

        <h1 className="mt-7 font-display text-3xl leading-tight sm:text-5xl">
          My {scopeLabel} Journey
        </h1>
        <p className="mt-2 text-xl font-light tracking-[0.3em] text-clay">{year}</p>

        <p className="mt-8 text-[10px] uppercase tracking-[0.35em] text-cream/45">
          Travel passport
        </p>

        <dl className="mx-auto mt-9 grid max-w-sm grid-cols-2 gap-x-8 gap-y-4 text-left text-[11px]">
          <div>
            <dt className="uppercase tracking-[0.2em] text-cream/45">Country</dt>
            <dd className="mt-1 text-sm text-cream">{trip.countryName}</dd>
          </div>
          <div>
            <dt className="uppercase tracking-[0.2em] text-cream/45">
              {regionWord}
            </dt>
            <dd className="mt-1 text-sm text-cream">{regionLine ?? "—"}</dd>
          </div>
          <div>
            <dt className="uppercase tracking-[0.2em] text-cream/45">Holder</dt>
            <dd className="mt-1 text-sm text-cream">{holder}</dd>
          </div>
          <div>
            <dt className="uppercase tracking-[0.2em] text-cream/45">Passport no.</dt>
            <dd className="mt-1 text-sm text-cream">{passportNo}</dd>
          </div>
          <div>
            <dt className="uppercase tracking-[0.2em] text-cream/45">Places visited</dt>
            <dd className="mt-1 text-sm text-cream">
              {visited}
              <span className="text-cream/45">/{placeIds.length}</span>
            </dd>
          </div>
          <div>
            <dt className="uppercase tracking-[0.2em] text-cream/45">Stamps</dt>
            <dd className="mt-1 text-sm text-clay">
              {collected}
              <span className="text-cream/45">/{allCollectibles.length}</span>
            </dd>
          </div>
        </dl>

        <p className="passport-mrz mt-10 border-t border-cream/15 pt-4 text-cream/35">
          P&lt;{trip.countryName.slice(0, 3).toUpperCase()}
          {holder.toUpperCase().replace(/[^A-Z]/g, "")}&lt;&lt;
          {scopeLabel.toUpperCase().replace(/[^A-Z]/g, "")}&lt;&lt;&lt;{passportNo.replace("-", "")}
          {year}
        </p>
      </div>
    </div>
  );

  const leaves: Leaf[] = [];

  // The route map opens the book, as an endpaper map does.
  if (stops.length > 0 && country) {
    leaves.push({
      id: "route",
      label: "The route",
      content: (
        <>
          <h2 className="font-display text-2xl text-forest">Where you went</h2>
          <p className="mt-1 text-sm text-neutral-600">
            {stops.map((s) => s.name).join(" → ")}
          </p>
          <div className="mt-5">
            <RouteMap countryCode={country.code} stops={stops} />
          </div>
        </>
      ),
    });
  }

  // One leaf per city. The passport is scoped to a state already, so grouping
  // every city onto a single state page wastes the book — each place deserves
  // its own page, as a real passport gives each border its own stamp.
  for (const [regionName, group] of sections.entries()) {
    const tier = kindOfRegion(regionName);

    for (const chapter of group) {
      const style = pageStyleFor(
        chapter.places.map((p) => p.kind),
        regionName,
      );
      const visitedHere = chapter.places.filter((p) => progress.places.has(p.id)).length;

      // A leaf is a page, and a page holds a page's worth. Letting a city's
      // places all land on one leaf made it scroll far past the book it sits
      // in — a city with ten places produced one enormous page.
      const sheets: typeof chapter.places[] = [];
      for (let i = 0; i < chapter.places.length; i += PLACES_PER_LEAF) {
        sheets.push(chapter.places.slice(i, i + PLACES_PER_LEAF));
      }
      if (sheets.length === 0) sheets.push([]);

      sheets.forEach((sheet, sheetIndex) => {
      const continued = sheetIndex > 0;
      leaves.push({
        id: `${regionName}-${chapter.cityName}-${sheetIndex}`,
        // The folio at the foot names the place, not the paper stock.
        label:
          sheets.length > 1
            ? `${regionName} · ${chapter.cityName} ${sheetIndex + 1}/${sheets.length}`
            : `${regionName} · ${chapter.cityName}`,
        content: (
          <div className={`-mx-2 rounded-md px-2 py-3 ${style.surface}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div>
                {/* A page read on its own says its country, tier and state. */}
                <p className="text-[10px] uppercase tracking-[0.3em] text-neutral-500">
                  {regionName} · {tier}
                </p>
                <h2 className={`mt-1 font-display text-3xl ${style.heading}`}>
                  {chapter.cityName}
                  {continued && (
                    <span className="ml-2 align-middle text-sm font-normal text-neutral-500">
                      continued
                    </span>
                  )}
                </h2>
              </div>
              <p className="shrink-0 whitespace-nowrap text-right text-[11px] uppercase tracking-[0.18em] text-neutral-500">
                {/* The city's total, not this sheet's — the count is about the
                    place, and repeating "2/2" on each sheet would mislead. */}
                {visitedHere}/{chapter.places.length}{" "}
                {chapter.places.length === 1 ? "place" : "places"}
                <span className="mt-0.5 block normal-case tracking-normal text-neutral-500/70">
                  {style.label}
                </span>
              </p>
            </div>
            <span className={`mt-2 block h-px w-full ${style.rule}`} />

            <div className="mt-6 space-y-4">
              {sheet.map((place, pi) => {
                const done = progress.places.has(place.id);
                const photo = photos.get(place.id);
                return (
                  <Reveal key={place.id} delay={pi * 80}>
                    <div
                      className={`relative overflow-hidden rounded-md border bg-cream shadow-sm ${
                        done ? "border-clay/40" : "border-ink/[0.08]"
                      }`}
                    >
                      <div className="relative h-44 bg-surface">
                        {photo ? (
                          <img
                            src={photo.url}
                            alt=""
                            className={`h-full w-full object-cover ${
                              done ? "washed" : "opacity-40 grayscale"
                            }`}
                          />
                        ) : (
                          <div className="h-full w-full bg-surface" />
                        )}
                        {done && (
                          <span className="stamp-in absolute right-3 top-3 -rotate-12 rounded-md border-2 border-clay bg-cream/90 px-2 py-1 text-[10px] font-bold uppercase tracking-widest text-clay shadow-sm">
                            Visited
                          </span>
                        )}
                      </div>
                      <div className="px-4 py-3">
                        <p className={`text-sm ${done ? "text-forest" : "text-neutral-500"}`}>
                          {place.name}
                        </p>
                        {place.summary && (
                          <p className="mt-1 text-xs leading-relaxed text-neutral-600">
                            {place.summary}
                          </p>
                        )}
                      </div>
                    </div>
                  </Reveal>
                );
              })}
            </div>

            {sheetIndex === sheets.length - 1 && chapter.collectibles.length > 0 && (
              <ul className="mt-4 grid gap-2.5">
                {chapter.collectibles.map((item) => {
                  const done = progress.collectibles.has(item.id);
                  return (
                    <li
                      key={item.id}
                      className={`relative flex items-start gap-3 overflow-hidden rounded-md border px-4 py-3 ${
                        done
                          ? "border-clay/50 bg-accent-100"
                          : "border-dashed border-ink/15 opacity-55"
                      }`}
                    >
                      {done && <Sparkles />}
                      <span
                        className={`relative text-lg leading-none ${
                          done ? "text-clay" : "text-neutral-400"
                        }`}
                        aria-hidden
                      >
                        {kindOf(item.kind).icon}
                      </span>
                      <span className="relative">
                        <span className={done ? "text-forest" : "text-neutral-600"}>
                          {item.name}
                        </span>
                        <span className="mt-0.5 block text-xs text-neutral-500">
                          {done ? "Collected" : "Not collected"}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ),
      });
      });
    }
  }

  if (memories.length > 0) {
    leaves.push({
      id: "memories",
      label: "Memories",
      content: (
        <>
          <h2 className="font-display text-2xl text-forest">Your memories</h2>
          <p className="mt-1 text-sm text-neutral-600">
            What you kept from the trip.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {memories.map((m, i) => (
              <Reveal key={m.id} delay={i * 70} className="h-full">
                <figure className="h-full overflow-hidden rounded-xl border border-clay/20 bg-cream">
                  {m.imagePath && (
                    <img
                      src={`/api/uploads/${m.imagePath}`}
                      alt=""
                      className="washed h-36 w-full object-cover"
                    />
                  )}
                  {m.note && (
                    <figcaption className="px-4 py-3 text-sm leading-relaxed text-neutral-600">
                      {m.note}
                    </figcaption>
                  )}
                </figure>
              </Reveal>
            ))}
          </div>
        </>
      ),
    });
  }

  return (
    <div className="flex min-h-dvh bg-paper">
      <Sidebar />
      <main className="relative min-w-0 flex-1">
        <TripNav slug={slug} current="passport" />
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-8 sm:py-20">
        <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
          <Link href={`/trip/${slug}`} className="text-sm text-neutral-600 transition hover:text-clay">
            ← Itinerary
          </Link>
          <PassportActions title={`My ${scopeLabel} Journey`} />
        </div>

        <div className="mt-8">
          <PassportBook cover={cover} leaves={leaves} />
        </div>

        <div className="mt-12 text-center print:hidden">
          <Link
            href={`/trip/${slug}/collect`}
            className="text-sm text-clay transition hover:text-clay/80"
          >
            ← Update what you collected
          </Link>
        </div>
      </div>
      </main>
    </div>
  );
}
