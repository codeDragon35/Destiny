import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import TripNav from "@/components/TripNav";
import { notFound } from "next/navigation";
import { regionsForPlaces, tripPlaceOptions } from "@/modules/trip/queries";
import { tripAccess } from "@/modules/trip/access";
import TripSharing from "@/components/TripSharing";
import RouteLine from "@/components/RouteLine";
import PhotoFallback from "@/components/PhotoFallback";
import { ideasForFreeDays, loadTripNotes } from "@/modules/trip/notes-data";
import { collectiblesByPlaceIds } from "@/modules/souvenir/queries";
import {
  eventsForPlaces,
  seasonalityForPlaces,
  formatRange,
  monthInRange,
  monthName,
} from "@/modules/destination/seasons";
import { kindOf } from "@/components/CollectibleBadge";
import { getPhoto } from "@/modules/media/wikimedia";
import { getCountryBySlug, activitiesByPlaceIds } from "@/modules/destination/queries";
import Hero from "@/components/Hero";
import { eventTone } from "@/lib/event-tone";
import { accentFor } from "@/lib/accent";
import GuidePanel from "@/components/GuidePanel";
import SaveOffline from "@/components/SaveOffline";
import { guideView } from "@/modules/trip/guide";

export const dynamic = "force-dynamic";

const KIND_LABEL: Record<string, string> = {
  attraction: "Attraction",
  nature: "Nature",
  culture: "Culture",
  food: "Food",
  hidden_gem: "Hidden gem",
};

const KIND_COLOR: Record<string, string> = {
  attraction: "text-clay",
  nature: "text-neutral-700",
  culture: "text-clay",
  food: "text-accent-600",
  hidden_gem: "text-clay",
};

function hours(minutes: number) {
  const h = minutes / 60;
  return Number.isInteger(h) ? `${h}h` : `${h.toFixed(1)}h`;
}

export default async function TripPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await tripAccess(slug);
  if (!access) notFound();
  const { trip, isOwner } = access;

  const days = trip.plan.days ?? [];
  // AI notes, when written. Labelled as such wherever shown: they explain the
  // plan and are never treated as verified data.
  const narrative = trip.plan.narrative ?? null;
  const collectibles = await collectiblesByPlaceIds(
    days.flatMap((d) => d.places.map((p) => p.id)),
  );
  const collectibleCount = [...collectibles.values()].reduce((n, list) => n + list.length, 0);

  const placeIds = days.flatMap((d) => d.places.map((p) => p.id));
  const [seasons, events, tripNotes, freeIdeas] = await Promise.all([
    seasonalityForPlaces(placeIds),
    eventsForPlaces(placeIds),
    loadTripNotes(trip),
    ideasForFreeDays(
      trip.countrySlug,
      [...new Set(days.filter((d) => d.free).map((d) => d.cityName))],
      placeIds,
    ),
  ]);

  // Month of travel drives both the "bad timing" warnings and which events are catchable.
  const travelMonth = trip.startDate ? new Date(trip.startDate).getUTCMonth() + 1 : null;

  const allPlaces = days.flatMap((d) => d.places);
  const photoList = await Promise.all(
    allPlaces.map((pl) => getPhoto("places", pl.id, pl.name, pl.wikidataId).catch(() => null)),
  );
  const photos = new Map(allPlaces.map((pl, i) => [pl.id, photoList[i]]));
  const country = await getCountryBySlug(trip.countrySlug);
  // Only the activities the traveller actually chose, so the day says what they
  // are doing at a place rather than only how long it takes.
  const chosenIds = new Set(trip.activityIds ?? []);
  const activitiesByPlace = await activitiesByPlaceIds(placeIds);
  const regionLabelByPlace = Object.fromEntries(
    [...(await regionsForPlaces(placeIds)).entries()],
  );
  const chosenActivities = new Map(
    [...activitiesByPlace.entries()].map(([id, list]) => [
      id,
      list.filter((a) => chosenIds.has(a.id)),
    ]),
  );
  // Lead with the most striking place on the trip, as the city pages do.
  const accent = accentFor(country?.motif);
  const heroPhoto =
    photoList.find((photo, i) => photo && allPlaces[i].kind === "nature") ??
    photoList.find(Boolean) ??
    null;
  const totalPlaces = days.reduce((n, d) => n + d.places.length, 0);
  const view = guideView(trip);
  // Name where the trip actually goes. "1 day in India" is true but useless
  // when every stop is in one state.
  const regionNames = [...new Set(Object.values(regionLabelByPlace))];
  const scopeLabel =
    regionNames.length > 0 && regionNames.length <= 2
      ? regionNames.join(" & ")
      : trip.countryName;
  const cities = [...new Set(days.map((d) => d.cityName))];
  // Places the traveller chose that the planner could not fit.
  const scheduledIds = new Set(placeIds);
  const droppedNames = (
    await tripPlaceOptions((trip.placeIds ?? []).filter((id) => !scheduledIds.has(id)))
  ).map((p) => p.name);

  return (
    <div className="flex min-h-dvh bg-paper">
      <Sidebar />
      <main className="relative min-w-0 flex-1">
      <Hero
        title={`${days.length} ${days.length === 1 ? "day" : "days"} in ${scopeLabel}`}
        photo={heroPhoto}
        seed={trip.slug}
        height="h-[42vh]"
        kicker={
          <Link
            href={`/country/${trip.countrySlug}`}
            className="inline-flex items-center gap-2 text-sm font-semibold text-white/85 transition hover:text-white"
          >
            <span aria-hidden>←</span> {trip.countryName}
          </Link>
        }
      />
      <TripNav slug={trip.slug} current="itinerary" editable={access.canEdit} />

      <div className="mx-auto max-w-5xl px-6 py-12 sm:px-10">
        <RouteLine days={days} origin={trip.plan.origin?.name ?? null} mode={trip.plan.mode} />

        <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-ink/10 py-5 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-neutral-600">Leaving</dt>
            <dd className="font-semibold text-ink">
              {trip.startDate
                ? new Date(trip.startDate).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                    timeZone: "UTC",
                  })
                : "Date not set"}
            </dd>
          </div>
          <div>
            <dt className="text-neutral-600">Seeing</dt>
            <dd className="font-semibold text-ink">
              {totalPlaces} {totalPlaces === 1 ? "place" : "places"}
              {collectibleCount > 0 ? `, ${collectibleCount} to collect` : ""}
            </dd>
          </div>
          <div>
            <dt className="text-neutral-600">Budget</dt>
            <dd className="font-semibold text-ink">
              {trip.budget ? `₹${trip.budget.toLocaleString("en-IN")}` : "Not set"}
            </dd>
          </div>
          <div>
            <dt className="text-neutral-600">Food</dt>
            <dd className="font-semibold capitalize text-ink">{trip.dietary ?? "Anything"}</dd>
          </div>
        </dl>

        {/* Name what was dropped. "Not enough places" was misleading when the
            real cause was travel eating the days, and it never said which of
            the traveller's own choices did not make it. */}
        {/* A trip with no origin has no journey there and no way home. Say so,
            rather than presenting a list of places that starts mid-trip. */}
        {!trip.plan.origin && (
          <p className="mt-6 rounded-xl border border-ink/10 bg-surface/50 px-5 py-4 text-sm text-neutral-700">
            This plan doesn&apos;t include getting to {cities[0] ?? trip.countryName} or home
            again — it was made without a starting point.{" "}
            <Link
              href={`/country/${trip.countrySlug}/plan?days=${trip.days}${
                trip.regionSlugs?.length === 1 ? `&region=${trip.regionSlugs[0]}` : ""
              }`}
              className="text-clay underline underline-offset-2 hover:text-clay/80"
            >
              Plan it with the journey included →
            </Link>
          </p>
        )}

        {droppedNames.length > 0 && (
          <div className="mt-6 rounded-xl border border-clay/20 bg-clay/5 px-5 py-4 text-sm text-clay/90">
            <p>
              {droppedNames.join(", ")} didn&apos;t fit{" "}
              {days.length === 1 ? "this single day" : `these ${days.length} days`} — the travel
              between stops took the time.
            </p>
            {/* Advise, don't just report: the planner knows exactly how many
                days this trip needs, so say the number. */}
            {trip.plan.daysNeeded ? (
              <p className="mt-2">
                This trip needs <strong className="font-medium">{trip.plan.daysNeeded} days</strong>{" "}
                to see everything you picked.{" "}
                <Link
                  href={`/country/${trip.countrySlug}/plan?days=${trip.plan.daysNeeded}${
                    trip.regionSlugs?.length === 1 ? `&region=${trip.regionSlugs[0]}` : ""
                  }`}
                  className="underline underline-offset-2 hover:text-clay"
                >
                  Replan with {trip.plan.daysNeeded} days →
                </Link>
              </p>
            ) : (
              <p className="mt-2">Ask for more days, or drop a stop.</p>
            )}
          </div>
        )}

        {trip.plan.unfilledDays > 0 && droppedNames.length === 0 && (
          <p className="mt-6 rounded-xl border border-clay/20 bg-clay/5 px-5 py-4 text-sm text-clay/90">
            This plan covers {days.length} of the {trip.days} days you asked for — it was made
            before the planner kept spare days as free days.{" "}
            <Link
              href={`/country/${trip.countrySlug}/plan?${new URLSearchParams({
                days: String(trip.days),
                ...(trip.plan.origin ? { origin: trip.plan.origin.name } : {}),
                ...(trip.plan.mode ? { mode: trip.plan.mode } : {}),
                ...(trip.budget ? { budget: String(trip.budget) } : {}),
                ...(trip.dietary ? { dietary: trip.dietary } : {}),
                ...(trip.startDate ? { start: trip.startDate } : {}),
                ...(trip.regionSlugs?.length === 1 ? { region: trip.regionSlugs[0] } : {}),
              })}`}
              className="font-semibold underline underline-offset-2"
            >
              Plan it again at {trip.days} days
            </Link>
          </p>
        )}

        {tripNotes.overview.length > 0 && (
          <div className="mt-10 max-w-3xl border-l-[5px] border-forest pl-5">
            <h2 className="text-xl font-extrabold text-forest">At a glance</h2>
            <ul className="mt-2 space-y-1.5 text-ink">
              {tripNotes.overview.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}

        {narrative?.overview && (
          <div className="mt-10 max-w-2xl rounded-md border border-leaf-300 bg-leaf-100 px-5 py-4">
            <p className="text-[11px] text-leaf-700 font-semibold">
              About this route · written by AI from your plan
            </p>
            <p className="mt-2 text-forest">{narrative.overview}</p>
          </div>
        )}

        {/* The days as stations on one line: solid for sightseeing, hollow
            for travel and free days. */}
        <ol className="relative mt-14 space-y-5 before:absolute before:bottom-8 before:left-[12px] before:top-8 before:w-[5px] before:bg-forest before:content-['']">
          {days.map((day, i) => {
            const minutes = day.places.reduce((n, p) => n + (p.visitMinutes ?? 120), 0);
            const dayNote = narrative?.days.find((d) => d.day === day.day)?.note;
            const factNotes = tripNotes.days.get(day.day) ?? [];
            // A food tip belongs to the first day in each city, not every one.
            const foodTip =
              days.findIndex((d) => d.cityName === day.cityName) === i
                ? narrative?.food.find((f) => f.cityName === day.cityName)?.tip
                : undefined;
            return (
              <li key={day.day} className="relative pl-11">
                <span
                  aria-hidden
                  className={`absolute left-[2.5px] top-[18px] h-6 w-6 rounded-full border-[3px] border-forest ${
                    day.places.length > 0 ? "bg-clay" : "bg-paper"
                  }`}
                />
                <div className="overflow-hidden rounded-lg border border-ink/10 bg-white shadow-sm">
                  <div className="flex items-baseline justify-between gap-4 border-b border-ink/10 px-6 py-4">
                    <div className="flex items-baseline gap-3">
                      <span className="text-sm font-bold text-forest">Day {day.day}</span>
                      <span className="text-xl font-extrabold text-ink">{day.cityName}</span>
                    </div>
                    <span className="text-sm text-neutral-600">
                      {day.free ? "Free" : day.places.length === 0 && day.travel ? "Travel" : hours(minutes)}
                    </span>
                  </div>

                  {/* Getting there is part of the day, and a long leg is the
                      whole of it — saying so is what stops the plan promising
                      two distant valleys on consecutive days. */}
                  {day.travel && (
                    <div
                      className={`flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b px-6 py-3 text-sm ${
                        day.travel.fullDay
                          ? "border-clay/20 bg-clay/5 text-clay"
                          : "border-ink/[0.08] bg-surface/40 text-neutral-700"
                      }`}
                    >
                      <span aria-hidden>{day.isReturn ? "⌂" : "→"}</span>
                      <span>
                        {day.isReturn
                          ? `Home to ${day.travel.toCityName}`
                          : `Travel from ${day.travel.fromCityName} to ${day.travel.toCityName}`}
                      </span>
                      <span className="text-xs text-neutral-600">
                        about {day.travel.km} km, {day.travel.hours} h
                      </span>
                      {day.travel.fullDay && (
                        <span className="w-full text-xs text-clay/90">
                          {day.travel.days > 1
                            ? `${day.travel.days} days on the road — it does not fit in one.`
                            : "A full day on the road — nothing else is planned."}
                        </span>
                      )}
                    </div>
                  )}

                  {day.returnLeg && (
                    <div className="flex flex-wrap items-baseline gap-x-3 border-b border-ink/[0.08] bg-surface/40 px-6 py-3 text-sm text-neutral-700">
                      <span aria-hidden>⌂</span>
                      <span>Home to {day.returnLeg.toCityName} afterwards</span>
                      <span className="text-xs text-neutral-600">
                        about {day.returnLeg.km} km, {day.returnLeg.hours} h
                      </span>
                    </div>
                  )}

                  {factNotes.length > 0 && (
                    <ul className="space-y-1 border-b border-ink/[0.08] bg-surface/30 px-6 py-3 text-sm text-neutral-700">
                      {factNotes.map((n) => (
                        <li key={n} className="flex gap-2">
                          <span aria-hidden className={accent.text}>•</span>
                          <span>{n}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {(dayNote || foodTip) && (
                    <div className="space-y-1 border-b border-ink/[0.08] bg-leaf-100/50 px-6 py-3 text-sm text-neutral-700">
                      {dayNote && <p>{dayNote}</p>}
                      {foodTip && (
                        <p>
                          <span className="text-leaf-700">To eat in {day.cityName}: </span>
                          {foodTip}
                        </p>
                      )}
                    </div>
                  )}

                  <ul className="divide-y divide-ink/10">
                    {day.free && (
                      <li className="px-6 py-4 text-sm">
                        <p className="text-forest">
                          A free day in {day.cityName} — yours to work, rest or explore.
                        </p>
                        {(freeIdeas.get(day.cityName) ?? []).length > 0 &&
                          days.findIndex((d) => d.free && d.cityName === day.cityName) === i && (
                            <div className="mt-2 text-neutral-700">
                              <span className="text-neutral-600">Within a day trip, if you want more: </span>
                              {(freeIdeas.get(day.cityName) ?? [])
                                .map((idea) =>
                                  idea.cityName === day.cityName
                                    ? idea.name
                                    : `${idea.name} (${idea.cityName}, ${idea.km} km)`,
                                )
                                .join(", ")}
                            </div>
                          )}
                      </li>
                    )}
                    {day.places.length === 0 && !day.travel && !day.free && (
                      <li className="px-6 py-4 text-sm text-neutral-600">
                        Nothing scheduled — a day to yourself.
                      </li>
                    )}
                    {day.places.map((place) => (
                      <li key={place.id} className="flex gap-4 px-6 py-4">
                        <div className="hidden h-20 w-28 shrink-0 overflow-hidden rounded-lg sm:block">
                          {photos.get(place.id) ? (
                            <img
                              src={photos.get(place.id)!.url}
                              alt=""
                              className="washed h-full w-full object-cover"
                            />
                          ) : (
                            <PhotoFallback />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                          <span className="text-forest">{place.name}</span>
                          <span className={`text-xs ${KIND_COLOR[place.kind] ?? "text-neutral-600"}`}>
                            {KIND_LABEL[place.kind] ?? place.kind}
                          </span>
                          {place.visitMinutes && (
                            <span className="text-xs text-neutral-600">
                              {hours(place.visitMinutes)}
                            </span>
                          )}
                        </div>
                        {place.summary && (
                          <p className="mt-1 text-sm leading-relaxed text-neutral-600">
                            {place.summary}
                          </p>
                        )}
                        {travelMonth &&
                          (() => {
                            const season = seasons.get(place.id);
                            const best = season?.bestMonths;
                            if (!best || best.length === 0 || best.includes(travelMonth)) return null;
                            return (
                              <p className="mt-2 text-sm text-accent-600">
                                <span aria-hidden>△</span> Better in{" "}
                                {best.map(monthName).join(", ")}
                                {season?.seasonNote && (
                                  <span className="block text-xs text-neutral-600">
                                    {season.seasonNote}
                                  </span>
                                )}
                              </p>
                            );
                          })()}

                        {(events.get(place.id) ?? [])
                          .filter(
                            (ev) =>
                              travelMonth === null ||
                              monthInRange(travelMonth, ev.startMonth, ev.endMonth),
                          )
                          .map((ev) => (
                            <p key={ev.id} className={`mt-2 text-sm ${eventTone(ev.name).text}`}>
                              <span aria-hidden>✦</span> {ev.name}{" "}
                              <span className="text-xs text-neutral-600">
                                {formatRange(ev.startMonth, ev.endMonth)}
                              </span>
                            </p>
                          ))}

                        {(chosenActivities.get(place.id) ?? []).map((act) => (
                          <div key={act.id} className="mt-2 border-l-2 border-clay/30 pl-3">
                            <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                              <span className="text-forest">{act.name}</span>
                              <span className="text-xs text-neutral-600">
                                {(act.minutes / 60).toFixed(1).replace(/\.0$/, "")}h ·{" "}
                                {act.effort}
                                {act.cost ? `, ₹${act.cost.toLocaleString("en-IN")}` : ", free"}
                              </span>
                            </p>
                            {act.summary && (
                              <p className="mt-0.5 text-xs text-neutral-600">{act.summary}</p>
                            )}
                            {act.bestTime && (
                              <p className="mt-0.5 text-xs text-clay">{act.bestTime}</p>
                            )}
                          </div>
                        ))}

                        {(collectibles.get(place.id) ?? []).map((item) => (
                          <p
                            key={item.id}
                            className="mt-2 flex flex-wrap items-baseline gap-x-2 text-sm text-clay"
                          >
                            <span aria-hidden>{kindOf(item.kind).icon}</span>
                            <span>{item.name}</span>
                            {item.whereToGet && (
                              <span className="text-xs text-neutral-600">{item.whereToGet}</span>
                            )}
                          </p>
                        ))}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            );
          })}
        </ol>

        <div className="mt-12 flex flex-wrap items-center gap-4">
          <Link
            href={`/trip/${trip.slug}/collect`}
            className="rounded-full bg-clay px-6 py-2.5 text-sm font-medium text-cream transition hover:bg-clay/90"
          >
            Create my passport
          </Link>
          <SaveOffline
            urls={[
              `/trip/${trip.slug}`,
              ...days.map((d) => `/trip/${trip.slug}/today?day=${d.day}`),
              `/trip/${trip.slug}/guide`,
              `/trip/${trip.slug}/passport`,
            ]}
          />
          <GuidePanel
            view={view}
            tripSlug={trip.slug}
            countryName={trip.countryName}
            countrySlug={trip.countrySlug}
            days={trip.days}
            accentHex={accent.hex}
          />
          <Link
            href={`/country/${trip.countrySlug}/plan`}
            className="text-sm text-clay transition hover:text-clay/80"
          >
            Plan a different trip →
          </Link>
        </div>

        {isOwner && <TripSharing slug={trip.slug} tripId={trip.id} />}
      </div>
      </main>
    </div>
  );
}
