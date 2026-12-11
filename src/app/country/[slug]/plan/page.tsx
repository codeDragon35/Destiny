import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import Sidebar from "@/components/Sidebar";
import { prefillFromSearchParams, prefillToQuery } from "@/modules/trip/prefill";
import { aiEnabled } from "@/modules/ai/client";
import { interpretTrip } from "@/modules/ai/interpret";
import { narrateItinerary } from "@/modules/ai/narrate";
import { allow } from "@/modules/ratelimit";
import ModePicker from "@/components/ModePicker";
import {
  getCountryBySlug,
  listPlaceChoices,
  listCitiesForCountry,
  listPlacesForCity,
  activitiesByPlaceIds,
  listOriginChoices,
  listRegionsForCountry,
  listCityRegions,
} from "@/modules/destination/queries";
import { describeTrip as readDescription } from "@/modules/trip/describe";
import {
  planTrip,
  daysNeededFor,
  travelProfileFor,
  type Interest,
  type TravelMode,
} from "@/modules/trip/planner";
import { saveTrip, setTripNarrative } from "@/modules/trip/queries";
import { auth } from "@/auth";
import { accentFor } from "@/lib/accent";

export const dynamic = "force-dynamic";

const INTERESTS: { value: Interest; label: string }[] = [
  { value: "nature", label: "Nature" },
  { value: "culture", label: "Culture" },
  { value: "food", label: "Food" },
  { value: "hidden_gem", label: "Hidden gems" },
];

export default async function PlanPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const cityFilter = typeof query.city === "string" ? query.city : undefined;
  const regionFilter = typeof query.region === "string" ? query.region : undefined;
  // Pre-fill from the URL: the guide's "make it slower" chips and the
  // free-text interpreter both arrive this way. Validated before use.
  const prefill = prefillFromSearchParams(query);
  // What the interpreter understood, echoed back so the traveller can correct it.
  const understood = typeof query.understood === "string" ? query.understood.slice(0, 400) : null;
  const notice = typeof query.notice === "string" ? query.notice : null;
  const describedText = typeof query.described === "string" ? query.described.slice(0, 2000) : "";
  // Always offered: the rules-based reader costs nothing. AI, when a key is
  // set, is only a more forgiving reader of the same text.
  const usesAi = aiEnabled();
  const country = await getCountryBySlug(slug);
  if (!country) notFound();

  const all = await listPlaceChoices(country.id);
  const accent = accentFor(country.motif);

  // Arriving from a city or state page narrows the picker to just that place,
  // so a one-city trip does not mean scrolling the whole country.
  const choices = cityFilter
    ? all.filter((c) => c.citySlug === cityFilter)
    : regionFilter
      ? all.filter((c) => c.regionSlug === regionFilter)
      : all;

  const activities = await activitiesByPlaceIds(choices.map((c) => c.id));
  const originChoices = await listOriginChoices(country.id);

  const scopeName = cityFilter
    ? choices[0]?.cityName
    : regionFilter
      ? choices[0]?.regionName
      : null;

  // Group by region, then city, so the picker mirrors how people think about a trip.
  const byRegion = new Map<string, { name: string; cities: Map<string, typeof choices> }>();
  for (const choice of choices) {
    const key = choice.regionSlug ?? "elsewhere";
    const region = byRegion.get(key) ?? {
      name: choice.regionName ?? "Elsewhere",
      cities: new Map<string, typeof choices>(),
    };
    const city = region.cities.get(choice.cityName) ?? [];
    city.push(choice);
    region.cities.set(choice.cityName, city);
    byRegion.set(key, region);
  }

  async function describeTrip(formData: FormData) {
    "use server";
    const target = await getCountryBySlug(slug);
    if (!target) notFound();
    const text = String(formData.get("description") ?? "").trim().slice(0, 2000);
    if (!text) redirect(`/country/${slug}/plan`);

    const [origins, regions, cityRegions] = await Promise.all([
      listOriginChoices(target.id),
      listRegionsForCountry(target.id),
      listCityRegions(target.id),
    ]);
    const context = {
      originNames: origins.map((o) => o.name),
      regions: regions.map((r) => ({ slug: r.slug, name: r.name })),
      cities: cityRegions,
      today: new Date().toISOString().slice(0, 10),
    };

    // AI only when a key is configured, and rate-limited since each call costs
    // money; otherwise — or if it fails — the free rules-based reader.
    let result = null;
    if (aiEnabled() && (await allow("aiInterpret"))) {
      result = await interpretTrip(text, { countryName: target.name, ...context });
    }
    result ??= readDescription(text, context);

    const params = new URLSearchParams(prefillToQuery(result!.prefill));
    if (result!.regionSlug) params.set("region", result!.regionSlug);
    if (result!.understood) params.set("understood", result!.understood);
    params.set("described", text);
    redirect(`/country/${slug}/plan?${params}#details`);
  }

  async function createTrip(formData: FormData) {
    "use server";
    const target = await getCountryBySlug(slug);
    if (!target) notFound();
    if (!(await allow("planTrip"))) redirect(`/country/${slug}/plan?notice=busy`);

    const days = Math.min(30, Math.max(1, Number(formData.get("days")) || 5));
    const picked = INTERESTS.map((i) => i.value).filter((v) => formData.get(v) === "on");
    const interests = picked.length > 0 ? picked : (["culture"] as Interest[]);
    const dietary = (formData.get("dietary") as string)?.trim() || null;
    const startDate = (formData.get("startDate") as string)?.trim() || null;
    const budgetRaw = Number(formData.get("budget"));
    const budget = Number.isFinite(budgetRaw) && budgetRaw > 0 ? Math.round(budgetRaw) : null;

    const chosenPlaces = formData.getAll("place").map(String);

    // Where they start, so the plan can bring them home. Matched against the
    // seeded cities: an origin we cannot place has no coordinates, and guessing
    // at one would cost the journey wrongly.
    const originName = (formData.get("origin") as string)?.trim() ?? "";
    const originCity = (await listOriginChoices(target.id)).find(
      (c) => c.name.toLowerCase() === originName.toLowerCase(),
    );
    const origin = originCity
      ? {
          name: originCity.name,
          lat: originCity.lat,
          lng: originCity.lng,
          elevationM: originCity.elevationM,
        }
      : null;

    const modeRaw = formData.get("mode") as string;
    const mode = (["flight", "train", "bus", "car", "bike"] as const).includes(
      modeRaw as TravelMode,
    )
      ? (modeRaw as TravelMode)
      : null;

    const cities = await listCitiesForCountry(target.id);
    let placesByCity = await Promise.all(
      cities.map(async (c) => ({
        cityName: c.name,
        citySlug: c.slug,
        // Coordinates so the planner can charge travel time between cities.
        lat: c.lat,
        lng: c.lng,
        elevationM: c.elevationM,
        places: await listPlacesForCity(c.id),
      })),
    );

    // Honour an explicit selection; an empty one means "anywhere in the country".
    if (chosenPlaces.length > 0) {
      const wanted = new Set(chosenPlaces);
      placesByCity = placesByCity
        .map((c) => ({ ...c, places: c.places.filter((p) => wanted.has(p.id)) }))
        .filter((c) => c.places.length > 0);
    }

    // Chosen activities replace the place's default duration and stack, so
    // doing both the tiers walk and the viewpoint fills more of the day.
    const chosenActivityIds = formData.getAll("activity").map(String).filter(Boolean);

    if (chosenActivityIds.length > 0) {
      const byPlace = await activitiesByPlaceIds(
        placesByCity.flatMap((c) => c.places.map((p) => p.id)),
      );
      const wanted = new Set(chosenActivityIds);
      placesByCity = placesByCity.map((c) => ({
        ...c,
        places: c.places.map((p) => {
          const picked = (byPlace.get(p.id) ?? []).filter((a) => wanted.has(a.id));
          if (picked.length === 0) return p;
          const minutes = picked.reduce((n, a) => n + a.minutes, 0);
          return { ...p, visitMinutes: minutes };
        }),
      }));
    }

    const input = {
      days,
      interests,
      placesByCity,
      origin,
      mode,
      // Country speeds: fast rail in Japan or Italy is not Indian Railways.
      profile: travelProfileFor(target.code),
    };
    const plan = planTrip(input);
    // Worked out once, at save time: how many days this actually needs, so the
    // itinerary can advise rather than just report a shortfall.
    const needed = daysNeededFor(input);
    plan.daysNeeded = needed !== null && needed > days ? needed : null;
    const tripSlug = randomUUID().slice(0, 8);
    const session = await auth();

    await saveTrip({
      countryId: target.id,
      slug: tripSlug,
      days,
      interests,
      dietary,
      budget,
      plan,
      startDate,
      userId: session?.user?.id ?? null,
      placeIds: chosenPlaces,
      activityIds: chosenActivityIds,
    });

    // Notes are written after the response, so the itinerary appears at once
    // and the explanation joins it when ready. The plan never waits on AI.
    if (aiEnabled()) {
      after(async () => {
        const narrative = await narrateItinerary({
          countryName: target.name,
          days: plan.days,
          interests,
          dietary,
          startDate,
        });
        if (narrative) await setTripNarrative(tripSlug, narrative);
      });
    }

    redirect(`/trip/${tripSlug}`);
  }

  return (
    <div className="flex min-h-dvh bg-paper">
      <Sidebar />
      <main className="min-w-0 flex-1 px-6 py-10 sm:px-10">
        <Link
          href={`/country/${country.slug}`}
          className="text-sm text-neutral-600 transition hover:text-clay"
        >
          ← {country.name}
        </Link>

        <p className="mt-6 text-xs uppercase tracking-[0.18em] text-clay">Plan your trip</p>
        <h1 className="animate-float-in mt-2 font-display text-4xl text-forest sm:text-5xl">
          {scopeName ? `What will you see in ${scopeName}?` : `Where in ${country.name} are you going?`}
        </h1>
        <p className="mt-3 max-w-xl text-neutral-700">
          Tick the places you actually want. Leave everything unticked and we&apos;ll choose for
          you across {scopeName ?? `the whole of ${country.name}`}.
        </p>

        {notice && (
          <p role="status" className="mt-4 max-w-xl rounded-md border border-clay/25 bg-accent-100 px-4 py-3 text-sm text-forest">
            {notice === "busy"
              ? "You've done that a lot in the last hour — give it a little while, or fill in the form below."
              : "We couldn't read that just now. Fill in the details below instead."}
          </p>
        )}

          <form action={describeTrip} className="mt-6 max-w-2xl rounded-md border border-ink/[0.08] bg-cream p-5 shadow-sm">
            <label htmlFor="description" className="font-display text-lg text-forest">
              Tell us about your trip
            </label>
            <p className="mt-1 text-xs text-neutral-600">
              In your own words — we&apos;ll fill in the form below for you to check.
            </p>
            <textarea
              id="description"
              name="description"
              rows={3}
              maxLength={2000}
              defaultValue={describedText}
              placeholder="Ten quiet days in the mountains from Delhi, vegetarian, about ₹1 lakh, going by train in March."
              className="mt-3 w-full rounded-md border border-ink/10 bg-paper px-3 py-2 text-ink outline-none placeholder:text-neutral-500 focus:border-clay"
            />
            <button
              type="submit"
              className="mt-3 rounded-md bg-forest px-5 py-2 font-display text-sm text-cream transition hover:opacity-90"
            >
              Fill in the form
            </button>
          </form>

        {understood && (
          <p role="status" className="mt-4 max-w-2xl rounded-md border border-leaf-300 bg-leaf-100 px-4 py-3 text-sm text-forest">
            <span className="text-[11px] uppercase tracking-[0.16em] text-leaf-700">
              {usesAi ? "What we understood (AI)" : "What we read"}
            </span>
            <br />
            {understood} Check the details below before building.
          </p>
        )}

        {scopeName && (
          <Link
            href={`/country/${country.slug}/plan`}
            className="mt-3 inline-block text-sm text-clay hover:underline"
          >
            Plan across all of {country.name} instead →
          </Link>
        )}

        <form action={createTrip} className="mt-10 max-w-4xl">
          <div className="space-y-8">
            {[...byRegion.entries()].map(([key, region]) => (
              <section key={key} className="rounded-md border border-ink/[0.08] bg-cream p-6 shadow-sm">
                <h2 className="font-display text-2xl text-forest">{region.name}</h2>

                <div className="mt-4 space-y-5">
                  {[...region.cities.entries()].map(([cityName, places]) => (
                    <div key={cityName}>
                      <p className="text-xs uppercase tracking-wide text-neutral-600">
                        {cityName}
                      </p>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {places.map((place) => (
                          <div key={place.id} className="group/place">
                          <label
                            className="flex cursor-pointer items-start gap-3 rounded-md border border-ink/10 bg-paper px-4 py-3 transition hover:border-clay/50 has-[:checked]:border-clay has-[:checked]:bg-accent-100"
                          >
                            <input
                              type="checkbox"
                              name="place"
                              value={place.id}
                              className="mt-1 h-4 w-4 accent-[#C67139]"
                            />
                            <span className="min-w-0">
                              <span className="block text-sm text-forest">{place.name}</span>
                              {place.summary && (
                                <span className="mt-0.5 block text-xs text-neutral-600">
                                  {place.summary}
                                </span>
                              )}
                            </span>
                          </label>

                          {(activities.get(place.id) ?? []).length > 0 && (
                            <fieldset className="mt-2 hidden space-y-1.5 group-has-[input[name=place]:checked]/place:block">
                              <legend className="mb-1.5 text-[11px] uppercase tracking-wide text-neutral-500">
                                How do you want to do it? Pick any, or none.
                              </legend>
                              {(activities.get(place.id) ?? []).map((act) => (
                                <label
                                  key={act.id}
                                  className="flex cursor-pointer items-start gap-3 rounded-md border border-ink/10 bg-paper px-3 py-2.5 transition hover:border-clay/50 has-[:checked]:border-clay has-[:checked]:bg-accent-100"
                                >
                                  <input
                                    type="checkbox"
                                    name="activity"
                                    value={act.id}
                                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#C67139]"
                                  />
                                  <span className="min-w-0">
                                    <span className="flex flex-wrap items-baseline gap-x-2">
                                      <span className="text-sm text-forest">{act.name}</span>
                                      <span className="text-xs text-neutral-500">
                                        {(act.minutes / 60).toFixed(1).replace(/\.0$/, "")}h ·{" "}
                                        {act.effort}
                                        {act.cost ? ` · ₹${act.cost.toLocaleString("en-IN")}` : ""}
                                      </span>
                                    </span>
                                    {act.summary && (
                                      <span className="mt-0.5 block text-xs text-neutral-600">
                                        {act.summary}
                                      </span>
                                    )}
                                    {act.bestTime && (
                                      <span className="mt-0.5 block text-xs text-clay">
                                        {act.bestTime}
                                      </span>
                                    )}
                                  </span>
                                </label>
                              ))}
                            </fieldset>
                          )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>

          <section id="details" className="mt-8 scroll-mt-8 rounded-md border border-ink/[0.08] bg-cream p-6 shadow-sm">
            <h2 className="font-display text-2xl text-forest">How do you travel?</h2>

            <div className="mt-5 flex flex-wrap gap-6">
              <div>
                <label htmlFor="days" className="block text-xs text-neutral-600">
                  How many days?
                </label>
                <input
                  id="days"
                  name="days"
                  type="number"
                  min={1}
                  max={30}
                  defaultValue={prefill.days ?? 5}
                  className="mt-1.5 w-28 rounded-md border border-ink/10 bg-paper px-3 py-2 text-ink outline-none focus:border-clay"
                />
              </div>

              <div>
                <label htmlFor="origin" className="block text-xs text-neutral-600">
                  Where are you starting from?
                </label>
                {/* Required: without it the plan cannot cost the journey there
                    or bring the traveller home, and silently produced a list of
                    places that began mid-trip and ended nowhere. */}
                <input
                  id="origin"
                  name="origin"
                  list="origin-cities"
                  required
                  defaultValue={prefill.origin ?? undefined}
                  placeholder="Delhi"
                  autoComplete="off"
                  className="mt-1.5 w-44 rounded-md border border-ink/10 bg-paper px-3 py-2 text-ink outline-none placeholder:text-neutral-500 focus:border-clay"
                />
                <p className="mt-1 text-[11px] text-neutral-500">
                  We&apos;ll plan the way there and back.
                </p>
                <datalist id="origin-cities">
                  {originChoices.map((c) => (
                    <option key={c.slug} value={c.name} />
                  ))}
                </datalist>
              </div>

              <div>
                <label htmlFor="startDate" className="block text-xs text-neutral-600">
                  When are you going?
                </label>
                <input
                  id="startDate"
                  name="startDate"
                  type="date"
                  defaultValue={prefill.startDate ?? undefined}
                  className="mt-1.5 rounded-md border border-ink/10 bg-paper px-3 py-2 text-ink outline-none focus:border-clay"
                />
              </div>

              <div>
                <label htmlFor="budget" className="block text-xs text-neutral-600">
                  Budget
                </label>
                <input
                  id="budget"
                  name="budget"
                  type="number"
                  min={0}
                  defaultValue={prefill.budget ?? undefined}
                  placeholder="100000"
                  className="mt-1.5 w-40 rounded-md border border-ink/10 bg-paper px-3 py-2 text-ink outline-none placeholder:text-neutral-500 focus:border-clay"
                />
              </div>
            </div>

            <ModePicker countrySlug={country.slug} initialMode={prefill.mode} />

            <fieldset className="mt-6">
              <legend className="text-xs text-neutral-600">What do you enjoy?</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {INTERESTS.map((i) => (
                  <label
                    key={i.value}
                    className="cursor-pointer rounded-full border border-ink/12 bg-paper px-4 py-1.5 text-sm text-neutral-700 transition hover:border-clay has-[:checked]:border-clay has-[:checked]:bg-accent-100 has-[:checked]:text-forest"
                  >
                    <input
                      type="checkbox"
                      name={i.value}
                      defaultChecked={prefill.interests.includes(i.value)}
                      className="sr-only"
                    />
                    {i.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="mt-6">
              <label htmlFor="dietary" className="block text-xs text-neutral-600">
                Dietary needs
              </label>
              <input
                id="dietary"
                name="dietary"
                defaultValue={prefill.dietary ?? undefined}
                placeholder="Vegetarian, halal, gluten-free…"
                className="mt-1.5 w-full max-w-md rounded-md border border-ink/10 bg-paper px-3 py-2 text-ink outline-none placeholder:text-neutral-500 focus:border-clay"
              />
            </div>
          </section>

          <button
            type="submit"
            className="mt-8 rounded-md px-8 py-3 font-display text-cream shadow-md transition hover:opacity-90"
            style={{ backgroundColor: accent.hex }}
          >
            Build my itinerary →
          </button>
        </form>
      </main>
    </div>
  );
}
