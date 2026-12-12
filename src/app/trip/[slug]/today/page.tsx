import Link from "next/link";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { allow } from "@/modules/ratelimit";
import { forecastFor } from "@/modules/weather";
import { loadTripNotes } from "@/modules/trip/notes-data";
import { dateOfTripDay } from "@/modules/weather/forecast";
import Sidebar from "@/components/Sidebar";
import TripNav from "@/components/TripNav";
import Reveal from "@/components/Reveal";
import { tripAccess } from "@/modules/trip/access";
import { currentDayNumber, scheduleFor } from "@/modules/trip/today";
import { addExpense, deleteExpense, listExpenses } from "@/modules/trip/expenses";
import {
  EXPENSE_CATEGORIES,
  categoryLabel,
  parseExpense,
  summariseExpenses,
} from "@/modules/trip/expense-rules";
import { collectiblesByPlaceIds } from "@/modules/souvenir/queries";
import { listMemories } from "@/modules/passport/memories";
import { getPhoto } from "@/modules/media/wikimedia";
import { getCountryBySlug } from "@/modules/destination/queries";
import { accentFor } from "@/lib/accent";
import SubmitButton from "@/components/SubmitButton";

export const dynamic = "force-dynamic";

/** Screen 1g — the live trip. Today's stops, what you've spent, what you've kept. */
export default async function TodayPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ day?: string }>;
}) {
  const { slug } = await params;
  const { day: dayParam } = await searchParams;

  const access = await tripAccess(slug);
  if (!access) notFound();
  const { trip, canEdit } = access;

  const days = trip.plan.days ?? [];
  // Before or after the trip there is no "today", so fall back to day one and
  // let the page say it is a preview rather than pretending the trip is live.
  const liveDay = currentDayNumber(trip.startDate, days.length);
  const requested = dayParam ? Number(dayParam) : null;
  const dayNumber = Math.min(
    days.length,
    Math.max(1, requested && Number.isFinite(requested) ? requested : (liveDay ?? 1)),
  );
  const isLive = liveDay !== null && liveDay === dayNumber;

  const day = days[dayNumber - 1];
  if (!day) notFound();

  const country = await getCountryBySlug(trip.countrySlug);
  const accent = accentFor(country?.motif);
  const schedule = scheduleFor(day);

  // Weather for where the day is spent, when the date is within forecast range.
  const where = day.places[0];
  const isoDate = dateOfTripDay(trip.startDate, dayNumber);
  const forecastPromise =
    where && isoDate ? forecastFor(where.lat, where.lng).catch(() => null) : Promise.resolve(null);

  const [photos, collectibles, memories, expenses, forecasts, tripNotes] = await Promise.all([
    Promise.all(
      day.places.map((p) => getPhoto("places", p.id, p.name, p.wikidataId).catch(() => null)),
    ),
    collectiblesByPlaceIds(day.places.map((p) => p.id)),
    listMemories(trip.id),
    listExpenses(trip.id),
    forecastPromise,
    loadTripNotes(trip),
  ]);
  const todaysNotes = tripNotes.days.get(dayNumber) ?? [];
  const weather = forecasts?.find((f) => f.date === isoDate) ?? null;

  // Real spending, logged by the traveller — not the budget scaled by days elapsed.
  const spending = summariseExpenses(expenses);
  const todaysExpenses = expenses.filter((e) => e.dayNumber === dayNumber);

  async function logExpense(formData: FormData) {
    "use server";
    const target = await tripAccess(slug);
    if (!target) notFound();
    // Re-check on write: the page render is not a security boundary.
    if (!target.canEdit) return;
    if (!(await allow("write"))) return;
    const input = parseExpense(
      {
        category: formData.get("category"),
        amount: formData.get("amount"),
        note: formData.get("note"),
        day: formData.get("day"),
      },
      target.trip.plan.days?.length ?? 0,
    );
    if (!input) return;
    await addExpense(target.trip.id, target.userId, input);
    revalidatePath(`/trip/${slug}/today`);
  }

  async function removeExpense(formData: FormData) {
    "use server";
    const target = await tripAccess(slug);
    if (!target || !target.canEdit) return;
    if (!(await allow("write"))) return;
    const id = String(formData.get("id") ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return;
    await deleteExpense(target.trip.id, id);
    revalidatePath(`/trip/${slug}/today`);
  }
  const todaysMemories = memories.filter(
    (m) => m.dayNumber === null || m.dayNumber === dayNumber,
  );
  const hero = photos.find(Boolean) ?? null;

  const dayDate = trip.startDate
    ? new Date(
        new Date(`${trip.startDate}T00:00:00Z`).getTime() + (dayNumber - 1) * 86_400_000,
      ).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
    : null;

  return (
    <div className="flex min-h-dvh bg-paper">
      <Sidebar />

      <main className="min-w-0 flex-1">
        <header className="relative overflow-hidden bg-forest px-6 pb-10 pt-20 text-white sm:px-10">
          {hero && (
            <img
              src={hero.url}
              alt=""
              className="washed absolute inset-0 h-full w-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/10" />
          <div className="relative">
            <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white/90">
              <span>
                Day {dayNumber} of {days.length} in {day.cityName}
                {dayDate ? `, ${dayDate}` : ""}
              </span>
              {!isLive && (
                <span className="rounded-sm bg-white/20 px-2 py-0.5 text-xs">Preview</span>
              )}
            </p>
            <h1 className="mt-2 text-[clamp(2.25rem,5vw,3.75rem)] font-black leading-none tracking-[-0.03em]">
              {day.places[0]?.name ?? day.cityName}
            </h1>

            <div className="mt-6 flex flex-wrap gap-2">
              <Link
                href={`/trip/${trip.slug}/today?day=${dayNumber}`}
                className="rounded-full bg-cream px-5 py-2 font-display text-sm text-forest"
              >
                Today
              </Link>
              <Link
                href={`/trip/${trip.slug}`}
                className="rounded-full border border-cream/30 px-5 py-2 font-display text-sm text-cream transition hover:bg-cream/10"
              >
                Full journey
              </Link>
            </div>
          </div>
        </header>
        <TripNav slug={trip.slug} current="today" editable={canEdit} />

        <div className="grid gap-8 px-6 py-10 sm:px-10 lg:grid-cols-[minmax(0,1fr)_300px]">
          <section>
            {day.free && (
              <div className="mb-4 rounded-md border border-leaf-300 bg-leaf-100 px-5 py-4">
                <p className="font-display text-xl text-forest">A free day in {day.cityName}</p>
                <p className="mt-1 text-sm text-neutral-700">
                  Nothing is scheduled — work, rest, or explore. Your itinerary lists places within a
                  day trip if you want more.
                </p>
              </div>
            )}
            {todaysNotes.length > 0 && (
              <ul className="mb-4 space-y-1.5 rounded-md border border-ink/[0.08] bg-cream px-5 py-4 text-sm text-neutral-700 shadow-sm">
                {todaysNotes.map((n) => (
                  <li key={n} className="flex gap-2">
                    <span aria-hidden className="text-clay">•</span>
                    <span>{n}</span>
                  </li>
                ))}
              </ul>
            )}
            <ol className="space-y-3">
              {schedule.map(({ place, time }, i) => {
                const items = collectibles.get(place.id) ?? [];
                return (
                  <Reveal key={place.id} delay={i * 70}>
                    <li
                      className={`overflow-hidden rounded-md border bg-cream shadow-sm ${
                        i === 0 ? "border-clay/40" : "border-ink/[0.08]"
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-3 border-b border-ink/[0.06] px-5 py-3">
                        <span
                          className={`rounded-full px-3 py-1 text-xs ${
                            i === 0 ? "bg-clay text-cream" : "bg-surface text-neutral-700"
                          }`}
                        >
                          {i === 0 && isLive ? `Now · ${time}` : time}
                        </span>
                        {place.visitMinutes && (
                          <span className="text-xs text-neutral-600">
                            {(place.visitMinutes / 60).toFixed(1).replace(/\.0$/, "")} hours
                          </span>
                        )}
                      </div>

                      <div className="flex gap-4 p-5">
                        <div className="h-24 w-32 shrink-0 overflow-hidden rounded-md bg-surface">
                          {photos[i] && (
                            <img
                              src={photos[i]!.url}
                              alt=""
                              className="washed h-full w-full object-cover"
                            />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <h2 className="font-display text-xl text-forest">{place.name}</h2>
                          {place.summary && (
                            <p className="mt-1 text-sm text-neutral-700">{place.summary}</p>
                          )}
                          {items.map((item) => (
                            <p key={item.id} className="mt-2 text-sm text-clay">
                              <span aria-hidden>✦</span> {item.name}
                              {item.whereToGet && (
                                <span className="ml-2 text-xs text-neutral-600">
                                  {item.whereToGet}
                                </span>
                              )}
                            </p>
                          ))}

                          <div className="mt-3 flex flex-wrap gap-2">
                            <a
                              href={`https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lng}#map=15/${place.lat}/${place.lng}`}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded-full border border-ink/12 px-4 py-1.5 text-xs text-forest transition hover:border-clay"
                            >
                              Navigate
                            </a>
                            <Link
                              href={`/trip/${trip.slug}/collect?day=${dayNumber}&place=${place.id}#memories`}
                              className="rounded-full px-4 py-1.5 text-xs text-cream transition hover:opacity-90"
                              style={{ backgroundColor: accent.hex }}
                            >
                              Add memory
                            </Link>
                          </div>
                        </div>
                      </div>
                    </li>
                  </Reveal>
                );
              })}
            </ol>

            <nav className="mt-6 flex flex-wrap gap-2">
              {days.map((d) => (
                <Link
                  key={d.day}
                  href={`/trip/${trip.slug}/today?day=${d.day}`}
                  className={`rounded-full px-4 py-1.5 text-sm transition ${
                    d.day === dayNumber
                      ? "bg-forest text-cream"
                      : "border border-ink/12 bg-cream text-neutral-700 hover:border-clay"
                  }`}
                >
                  Day {d.day}
                </Link>
              ))}
            </nav>
          </section>

          <aside className="space-y-4">
            {weather && (
              <div className="rounded-md border border-ink/[0.08] bg-cream p-5 shadow-sm">
                <p className="text-[11px] text-neutral-600 font-semibold">
                  Weather in {day.cityName}
                </p>
                <p className="mt-2 font-display text-2xl text-forest">
                  {weather.max}° <span className="text-base text-neutral-500">/ {weather.min}°</span>
                </p>
                <p className="text-sm text-neutral-700">
                  {weather.label}
                  {weather.rainChance !== null && weather.rainChance > 0
                    ? `, ${weather.rainChance}% chance of rain`
                    : ""}
                </p>
                {weather.warning && (
                  <p className="mt-2 rounded-sm bg-accent-100 px-3 py-2 text-xs text-forest">
                    {weather.warning}
                  </p>
                )}
                <p className="mt-2 text-[11px] text-neutral-500">Forecast from Open-Meteo.</p>
              </div>
            )}

            <div className="rounded-md border border-ink/[0.08] bg-cream p-5 shadow-sm">
              <p className="text-[11px] text-neutral-600 font-semibold">
                Spent so far
              </p>
              <p className="mt-2 font-display text-2xl text-forest">
                ₹{spending.total.toLocaleString("en-IN")}
              </p>
              {trip.budget ? (
                <>
                  <p className="text-xs text-neutral-600">
                    of ₹{trip.budget.toLocaleString("en-IN")}
                    {spending.total > trip.budget ? " — over budget" : ""}
                  </p>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface">
                    <div
                      className={`h-full rounded-full ${
                        spending.total > trip.budget ? "bg-accent-600" : "bg-clay"
                      }`}
                      style={{ width: `${Math.min(100, (spending.total / trip.budget) * 100)}%` }}
                    />
                  </div>
                </>
              ) : (
                <p className="text-xs text-neutral-600">No budget set for this trip.</p>
              )}

              {spending.categories.length > 0 && (
                <ul className="mt-4 space-y-1 text-xs">
                  {spending.categories.map((c) => (
                    <li key={c.category} className="flex justify-between">
                      <span className="text-neutral-600">{c.label}</span>
                      <span className="text-forest">₹{c.amount.toLocaleString("en-IN")}</span>
                    </li>
                  ))}
                </ul>
              )}

              {todaysExpenses.length > 0 && (
                <div className="mt-4 border-t border-ink/[0.06] pt-3">
                  <p className="text-[11px] text-neutral-600 font-semibold">
                    Day {dayNumber}
                  </p>
                  <ul className="mt-2 space-y-1.5 text-sm">
                    {todaysExpenses.map((e) => (
                      <li key={e.id} className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-neutral-700">
                          {e.note ?? categoryLabel(e.category)}
                        </span>
                        <span className="text-forest">₹{e.amount.toLocaleString("en-IN")}</span>
                        {canEdit && (
                          <form action={removeExpense}>
                            <input type="hidden" name="id" value={e.id} />
                            <button
                              type="submit"
                              aria-label={`Remove ${e.note ?? categoryLabel(e.category)}`}
                              className="px-1 text-neutral-500 hover:text-clay"
                            >
                              ×
                            </button>
                          </form>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {canEdit && (
                <form action={logExpense} className="mt-4 space-y-2 border-t border-ink/[0.06] pt-4">
                  <input type="hidden" name="day" value={dayNumber} />
                  <div className="flex gap-2">
                    <label className="sr-only" htmlFor="expense-category">
                      Category
                    </label>
                    <select
                      id="expense-category"
                      name="category"
                      className="min-w-0 flex-1 rounded-md border border-ink/12 bg-surface px-2 py-2 text-sm text-forest"
                    >
                      {EXPENSE_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <label className="sr-only" htmlFor="expense-amount">
                      Amount in rupees
                    </label>
                    <input
                      id="expense-amount"
                      name="amount"
                      inputMode="numeric"
                      required
                      placeholder="₹"
                      className="w-24 rounded-md border border-ink/12 bg-surface px-2 py-2 text-sm text-forest"
                    />
                  </div>
                  <label className="sr-only" htmlFor="expense-note">
                    What was it?
                  </label>
                  <input
                    id="expense-note"
                    name="note"
                    maxLength={200}
                    placeholder="What was it? (optional)"
                    className="w-full rounded-md border border-ink/12 bg-surface px-2 py-2 text-sm text-forest"
                  />
                  <SubmitButton
                    pendingLabel="Saving…"
                    className="w-full rounded-md bg-forest px-4 py-2 font-display text-sm text-cream transition hover:opacity-90"
                  >
                    Log spending
                  </SubmitButton>
                </form>
              )}
            </div>

            <div className="rounded-md border border-leaf-300 bg-leaf-100 p-5">
              <p className="text-[11px] text-leaf-700 font-semibold">
                Collected today
              </p>
              {todaysMemories.length === 0 ? (
                <p className="mt-2 text-sm text-neutral-700">
                  Nothing kept yet — add a photo or a line as you go.
                </p>
              ) : (
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {todaysMemories.slice(0, 6).map((m) => (
                    <div
                      key={m.id}
                      className="aspect-square overflow-hidden rounded-sm bg-surface"
                    >
                      {m.imagePath ? (
                        <img
                          src={`/api/uploads/${m.imagePath}`}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="grid h-full w-full place-items-center px-1 text-center text-[9px] text-neutral-600">
                          note
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <Link
                href={`/trip/${trip.slug}/collect?day=${dayNumber}#memories`}
                className="mt-4 inline-block rounded-md bg-clay px-5 py-2 font-display text-sm text-cream transition hover:bg-accent-600"
              >
                Add a memory
              </Link>
            </div>

            <div className="rounded-md border border-ink/[0.08] bg-cream p-5 shadow-sm">
              <p className="text-[11px] text-neutral-600 font-semibold">
                Journey progress
              </p>
              <p className="mt-2 font-display text-2xl text-forest">
                {dayNumber}
                <span className="text-base text-neutral-500">/{days.length}</span>
              </p>
              <Link
                href={`/trip/${trip.slug}/collect`}
                className="mt-3 inline-block text-xs text-clay hover:underline"
              >
                Stamp today into passport →
              </Link>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
