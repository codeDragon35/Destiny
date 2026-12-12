import type { PlannedDay, TravelMode } from "@/modules/trip/planner";

/**
 * The trip drawn as a transit line: where you start, each city with the days
 * spent there, and home again, with the journey time on each segment. This is
 * the design's one signature element — every trip page leads with it.
 *
 * Horizontal on wide screens; on a phone the same line runs down the page.
 */

type Station = { name: string; detail: string; home: boolean };
type Segment = { hours: number | null; km: number | null; days: number };

const MODE_WORD: Record<TravelMode, string> = {
  flight: "by air",
  train: "by train",
  bus: "by bus",
  car: "by car",
  bike: "by motorbike",
};

function dayRange(first: number, last: number) {
  return first === last ? `Day ${first}` : `Days ${first}–${last}`;
}

function hours(h: number) {
  return h >= 10 ? `${Math.round(h)} h` : `${Math.round(h * 10) / 10} h`;
}

export function routeFrom(days: PlannedDay[], origin: string | null) {
  const stations: Station[] = [];
  const segments: Segment[] = [];
  if (origin) stations.push({ name: origin, detail: "Start", home: true });

  for (const d of days) {
    if (d.isReturn) continue;
    const last = stations[stations.length - 1];
    if (last && !last.home && last.name === d.cityName) {
      // Extend this city's day range.
      const first = Number(last.detail.match(/\d+/)?.[0] ?? d.day);
      last.detail = dayRange(first, d.day);
      continue;
    }
    if (stations.length > 0) {
      segments.push({ hours: d.travel?.hours ?? null, km: d.travel?.km ?? null, days: d.travel?.days ?? 0 });
    }
    stations.push({ name: d.cityName, detail: dayRange(d.day, d.day), home: false });
  }

  if (origin && stations.length > 1) {
    const lastDay = days[days.length - 1];
    const home = lastDay?.isReturn ? lastDay.travel : lastDay?.returnLeg;
    segments.push({ hours: home?.hours ?? null, km: home?.km ?? null, days: home?.days ?? 0 });
    stations.push({ name: origin, detail: "Home", home: true });
  }
  return { stations, segments };
}

export default function RouteLine({
  days,
  origin,
  mode,
}: {
  days: PlannedDay[];
  origin: string | null;
  mode: TravelMode | null | undefined;
}) {
  const { stations, segments } = routeFrom(days, origin);
  if (stations.length < 2) return null;

  return (
    <figure className="m-0 md:pt-7" aria-label={`Route: ${stations.map((s) => s.name).join(", then ")}`}>
      <ol className="route flex flex-col md:flex-row md:items-start">
        {stations.map((s, i) => (
          <li
            key={`${s.name}-${i}`}
            className={`route-stop flex md:min-w-0 md:flex-col ${i < stations.length - 1 ? "md:flex-1" : "md:flex-none"}`}
          >
            {/* The station and the track leaving it. */}
            <div className="flex flex-col items-center md:w-full md:flex-row">
              {/* A fixed box, so small and large stations share one track line. */}
              <span className="z-10 grid h-6 w-6 shrink-0 place-items-center" aria-hidden>
                <span
                  className={`rounded-full border-[3px] border-forest ${
                    s.home ? "h-4 w-4 bg-paper" : "h-6 w-6 bg-clay"
                  }`}
                />
              </span>
              {i < stations.length - 1 && (
                <span className="route-track relative min-h-[52px] w-[5px] flex-1 bg-forest md:h-[5px] md:min-h-0 md:w-auto">
                  {segments[i]?.hours != null && (
                    <span className="absolute bottom-3 left-1/2 hidden -translate-x-1/2 whitespace-nowrap text-sm font-semibold text-clay md:block">
                      {hours(segments[i].hours!)}
                      {mode ? ` ${MODE_WORD[mode]}` : ""}
                    </span>
                  )}
                </span>
              )}
            </div>
            <div className="pb-5 pl-4 md:pb-0 md:pl-0 md:pr-4 md:pt-3">
              <p className={`leading-tight ${s.home ? "text-base font-semibold text-neutral-700" : "text-xl font-extrabold text-forest"}`}>
                {s.name}
              </p>
              <p className="text-sm text-neutral-600">{s.detail}</p>
              {i < segments.length && segments[i].hours !== null && (
                <p className="mt-1 text-sm font-semibold text-clay md:hidden">
                  ↓ {hours(segments[i].hours!)}
                  {mode ? ` ${MODE_WORD[mode]}` : ""}
                </p>
              )}
            </div>
            {i < segments.length && segments[i].hours !== null && (
              <p className="sr-only">
                Then {hours(segments[i].hours!)} {mode ? MODE_WORD[mode] : ""} to {stations[i + 1].name}.
              </p>
            )}
          </li>
        ))}
      </ol>
    </figure>
  );
}
