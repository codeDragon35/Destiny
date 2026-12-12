"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { Interest, TravelMode } from "@/modules/trip/planner";
import { estimateModes, type ModeEstimate } from "@/app/country/[slug]/plan/mode-estimate";

const MODES: { value: TravelMode; label: string }[] = [
  { value: "flight", label: "Flying" },
  { value: "train", label: "Train" },
  { value: "bus", label: "Bus" },
  { value: "car", label: "Own car" },
  { value: "bike", label: "Motorbike" },
];

/**
 * How they are travelling, with the days each way would need for the places
 * they have ticked. Answering "how long by bus?" before they commit is the
 * point — the same trip is four days by air and nine by motorbike.
 *
 * Estimates come from the planner itself, via a server action, so they cannot
 * drift from the itinerary that gets built.
 */
export default function ModePicker({
  countrySlug,
  initialMode = null,
}: {
  countrySlug: string;
  /** Pre-selected from the URL, e.g. when the trip was described in words. */
  initialMode?: TravelMode | null;
}) {
  const [estimates, setEstimates] = useState<ModeEstimate[]>([]);
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<TravelMode | null>(initialMode);
  const root = useRef<HTMLFieldSetElement>(null);

  // Re-cost whenever the chosen places, origin or interests change. Reading the
  // form directly keeps this in step without lifting the whole form into state.
  useEffect(() => {
    // The enclosing form, not the page's first: the planner page carries more
    // than one form, and reading the wrong one costs the wrong places.
    const form = root.current?.closest("form");
    if (!form) return;

    let timer: number | undefined;
    const recost = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const data = new FormData(form);
        const placeIds = data.getAll("place").map(String);
        const origin = String(data.get("origin") ?? "");
        const interests = (["nature", "culture", "food", "hidden_gem"] as Interest[]).filter(
          (i) => data.get(i) === "on",
        );
        if (placeIds.length === 0) {
          setEstimates([]);
          return;
        }
        startTransition(async () => {
          setEstimates(await estimateModes(countrySlug, placeIds, origin, interests));
        });
      }, 250);
    };

    form.addEventListener("change", recost);
    form.addEventListener("input", recost);
    recost();
    return () => {
      window.clearTimeout(timer);
      form.removeEventListener("change", recost);
      form.removeEventListener("input", recost);
    };
  }, [countrySlug]);

  const byMode = new Map(estimates.map((e) => [e.mode, e.days]));
  const known = estimates.map((e) => e.days).filter((d): d is number => d !== null);
  const fastest = known.length > 0 ? Math.min(...known) : null;

  return (
    <fieldset ref={root} className="mt-6">
      <legend className="text-xs text-neutral-600">How are you travelling?</legend>
      <p className="mt-1 text-[11px] text-neutral-500">
        It changes the plan — the days below are the least each way needs.
      </p>

      <div className="mt-2 flex flex-wrap gap-2">
        {MODES.map((m) => {
          const days = byMode.get(m.value);
          return (
            <label
              key={m.value}
              className="cursor-pointer rounded-full border border-ink/12 bg-paper px-4 py-1.5 text-sm text-neutral-700 transition hover:border-clay has-[:checked]:border-clay has-[:checked]:bg-accent-100 has-[:checked]:text-forest"
            >
              <input
                type="radio"
                name="mode"
                value={m.value}
                className="sr-only"
                defaultChecked={m.value === initialMode}
                onChange={() => setSelected(m.value)}
              />
              {m.label}
              {days != null && (
                <span
                  className={`ml-2 text-xs ${
                    days === fastest ? "text-clay" : "text-neutral-500"
                  }`}
                >
                  {days} {days === 1 ? "day" : "days"}
                </span>
              )}
            </label>
          );
        })}
      </div>

      {pending && estimates.length === 0 && (
        <p className="mt-2 text-[11px] text-neutral-500">Working out the journey…</p>
      )}

      {selected && byMode.get(selected) != null && (
        <p className="mt-2 text-[11px] text-neutral-600">
          By {MODES.find((m) => m.value === selected)?.label.toLowerCase()}, seeing these places
          takes at least{" "}
          <strong className="font-medium text-forest">{byMode.get(selected)} days</strong>{" "}
          including getting there and home. Ask for more and the extra days become free days.
        </p>
      )}
    </fieldset>
  );
}
