import { validateInterpretation, type InterpretedTrip } from "@/modules/ai/validate";
import type { Interest, TravelMode } from "./planner";

/**
 * Reads a traveller's own description of a trip — "ten quiet days in the hills
 * from Delhi, vegetarian, about ₹1 lakh, by train in March" — into planner
 * settings, with plain rules. No model, no API, no cost.
 *
 * It only fills what it is confident about and leaves the rest for the form,
 * and its output goes through the same validator the AI path uses, so an
 * origin it cannot place or a region we do not have is dropped, never guessed.
 */

export type DescribeContext = {
  /** Seeded cities a trip can start from. */
  originNames: string[];
  regions: { slug: string; name: string }[];
  /** Every seeded city with its region, so "a week in Leh" can scope to Ladakh. */
  cities: { name: string; regionSlug: string | null }[];
  /** ISO date, so "in March" resolves to the next March. */
  today: string;
};

const WORD_NUMBERS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, couple: 2, few: 3,
};
const NUM = `(\\d+(?:\\.\\d+)?|${Object.keys(WORD_NUMBERS).join("|")})`;
const toNumber = (s: string) => WORD_NUMBERS[s] ?? Number(s);

const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];
const MONTH_ABBR = MONTHS.map((m) => m.slice(0, 3));

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const word = (s: string, flags = "i") => new RegExp(`(?<![\\p{L}])${escape(s)}(?![\\p{L}])`, `${flags}u`);

export function parseDays(text: string): number | null {
  const t = text.toLowerCase();
  if (/\bfortnight\b/.test(t)) return 14;
  const weeks = t.match(new RegExp(`\\b${NUM}\\s*-?\\s*weeks?\\b`));
  if (weeks) return Math.round(toNumber(weeks[1]) * 7);
  if (/\b(?:a|one)\s+week\b|\bweek-long\b|\bweeklong\b/.test(t)) return 7;
  // Up to two describing words in between ("ten quiet days"), but never another
  // number word — "a few days" is three, not one.
  const filler = `(?:(?!(?:${Object.keys(WORD_NUMBERS).join("|")})\\b)[a-z]+\\s+){0,2}`;
  const days = t.match(new RegExp(`\\b${NUM}\\s*-?\\s*${filler}(days?|nights?)\\b`));
  if (days) {
    const n = Math.round(toNumber(days[1]));
    // Five nights away is six days of travel.
    return days[2].startsWith("night") ? n + 1 : n;
  }
  if (/\b(?:long\s+)?weekend\b/.test(t)) return /\blong\s+weekend\b/.test(t) ? 3 : 2;
  return null;
}

/** Rupees. Needs a currency word or a lakh/k/thousand unit, so "10 days" is never read as money. */
export function parseBudget(text: string): number | null {
  const t = text.toLowerCase().replace(/(\d),(?=\d)/g, "$1");
  const unit = t.match(/(\d+(?:\.\d+)?)\s*(lakhs?|lacs?|l\b|k\b|thousand|crores?)/);
  if (unit) {
    const n = Number(unit[1]);
    const u = unit[2];
    if (u.startsWith("crore")) return Math.round(n * 1e7);
    if (u.startsWith("la") || u === "l") return Math.round(n * 1e5);
    return Math.round(n * 1e3);
  }
  const plain = t.match(/(?:₹|rs\.?|inr|rupees?)\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:rupees|inr|rs\.?)(?![a-z])/);
  if (plain) return Math.round(Number(plain[1] ?? plain[2]));
  // "budget is around 20000", "20000 budget", "spend under 15000": a number of
  // four or more digits next to a money word. Four digits keeps years and
  // distances like "1500 km" out unless money is mentioned.
  const near = t.match(
    /(?:budget|spend|spending|cost|afford)\D{0,25}?(\d{4,})(?!\s*(?:km|m\b|metres|meters|ft))|(\d{4,})\s*(?:budget|to spend)\b/,
  );
  if (near) return Number(near[1] ?? near[2]);
  return null;
}

/**
 * A start date from "in March", "15 March", "March 15" or an ISO date. A month
 * on its own means its next occurrence; the current month means today.
 * "May" counts only after in/during/early/mid/late/this/next — it is also a verb.
 */
export function parseStartDate(text: string, today: string): string | null {
  const iso = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return iso[0];

  const t = text.toLowerCase();
  const names = [...MONTHS, ...MONTH_ABBR.filter((a) => a !== "may" && a !== "mar")].join("|");
  const re = new RegExp(
    `(?:\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?)?\\b(${names})\\b(?:\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b)?`,
    "g",
  );
  for (const m of t.matchAll(re)) {
    const name = m[2];
    const before = t.slice(Math.max(0, m.index - 12), m.index);
    if ((name === "may" || name === "march") && !/(in|during|early|mid|late|this|next|of|from)\s*-?\s*$/.test(before) && !m[1] && !m[3]) {
      continue;
    }
    const month = (MONTHS.includes(name) ? MONTHS.indexOf(name) : MONTH_ABBR.indexOf(name)) + 1;
    if (month < 1) continue;
    const day = Number(m[1] ?? m[3] ?? 0);

    const [ty, tm, td] = today.split("-").map(Number);
    let year = ty;
    if (month < tm || (month === tm && day > 0 && day < td)) year++;
    const d = day > 0 ? day : month === tm && year === ty ? td : 1;
    const date = new Date(Date.UTC(year, month - 1, d));
    if (date.getUTCMonth() !== month - 1) continue; // 31 February
    return date.toISOString().slice(0, 10);
  }
  return null;
}

const MODE_WORDS: [TravelMode, RegExp][] = [
  ["flight", /\b(?:fly|flying|flights?|by air|plane|airline)\b/i],
  ["train", /\b(?:by train|trains?|rail(?:way)?|vande bharat|rajdhani|shatabdi)\b/i],
  ["bus", /\b(?:by bus|buses|bus|coach)\b/i],
  ["bike", /\b(?:motor\s?bikes?|motorcycles?|bikes?|biking|ride|riding|royal enfield|bullet)\b/i],
  ["car", /\b(?:by car|car|drive|driving|road ?trip|self[- ]drive|cab|taxi)\b/i],
];

/** One mode, or null when none or several are named — the planner takes one per trip. */
export function parseMode(text: string): { mode: TravelMode | null; several: TravelMode[] } {
  const found = MODE_WORDS.filter(([, re]) => re.test(text)).map(([m]) => m);
  return { mode: found.length === 1 ? found[0] : null, several: found.length > 1 ? found : [] };
}

const DIETS: [string, RegExp][] = [
  ["vegan", /\bvegan\b/i],
  ["Jain", /\bjain\b/i],
  ["eggetarian", /\beggetarian\b/i],
  ["vegetarian", /(?<!non[- ]?)\b(?:pure[- ])?veg(?:etarian|gie|g)?\b(?![- ]?(?:and|&|or)\s+non)/i],
  ["halal", /\bhalal\b/i],
  ["kosher", /\bkosher\b/i],
  ["gluten-free", /\bgluten[- ]?free\b|\bcoeliac\b|\bceliac\b/i],
  ["dairy-free", /\b(?:dairy|lactose)[- ]?free\b|\blactose intolerant\b/i],
  ["no pork", /\bno pork\b/i],
  ["no beef", /\bno beef\b/i],
  ["nut allergy", /\bnut allerg(?:y|ic)\b|\ballergic to nuts\b/i],
];

export function parseDietary(text: string): string | null {
  if (/\bnon[- ]?veg(?:etarian)?\b/i.test(text) && !/\bvegan\b/i.test(text)) {
    // "non-veg" says what they eat, not a restriction — unless more follows.
    const rest = DIETS.filter(([label, re]) => label !== "vegetarian" && re.test(text)).map(([l]) => l);
    return rest.length > 0 ? rest.join(", ") : null;
  }
  const found = DIETS.filter(([, re]) => re.test(text)).map(([label]) => label);
  // Vegan and Jain already imply vegetarian.
  const tidy = found.filter((d) => !(d === "vegetarian" && (found.includes("vegan") || found.includes("Jain"))));
  return tidy.length > 0 ? tidy.join(", ") : null;
}

const INTEREST_WORDS: [Interest, RegExp][] = [
  [
    "nature",
    /\b(?:nature|mountains?|hills?|himalayas?|himalayan|treks?|trekking|hikes?|hiking|wildlife|safaris?|national parks?|tigers?|beach(?:es)?|lakes?|waterfalls?|forests?|valleys?|snow|outdoors?|scenic|views?|tea gardens?|backwaters|islands?|camping)\b/i,
  ],
  [
    "culture",
    /\b(?:culture|cultural|temples?|forts?|palaces?|history|historic(?:al)?|heritage|museums?|architecture|monuments?|monaster(?:y|ies)|spiritual|pilgrimage|art|festivals?|ruins|mosques?|churches|gurdwaras?|ghats?)\b/i,
  ],
  ["food", /\b(?:food|foodie|cuisine|street food|eat|eating|restaurants?|cooking|dishes|tasting)\b/i],
  [
    "hidden_gem",
    /\b(?:quiet|peaceful|calm|offbeat|off-beat|off the beaten (?:track|path)|hidden|undiscovered|less crowded|fewer crowds|avoid(?:ing)? (?:the )?crowds|secluded|remote|untouched|slow)\b/i,
  ],
];

export function parseInterests(text: string): Interest[] {
  return INTEREST_WORDS.filter(([, re]) => re.test(text)).map(([i]) => i);
}

/** City names that are also ordinary words or dishes: only matched when capitalised. */
const AMBIGUOUS = new Set(["mon", "puri", "diu", "patan"]);

function mentions(text: string, name: string) {
  return AMBIGUOUS.has(name.toLowerCase()) ? word(name, "").test(text) : word(name).test(text);
}

/** The starting city, from "from X", "starting in X", "based in X", "I live in X", "leaving X". */
export function parseOrigin(text: string, originNames: string[]): { name: string; span: string } | null {
  // Longest first, so "New Delhi" wins over "Delhi" if both exist.
  const names = [...originNames].sort((a, b) => b.length - a.length);
  for (const cue of ["from", "starting (?:in|from|at)", "based in", "live in", "living in", "leaving", "departing", "flying out of"]) {
    for (const name of names) {
      const re = new RegExp(`\\b${cue}\\s+(?:the city of\\s+)?${escape(name)}(?![\\p{L}])`, AMBIGUOUS.has(name.toLowerCase()) ? "u" : "iu");
      const m = text.match(re);
      if (m) return { name, span: m[0] };
    }
  }
  return null;
}

/**
 * Where they want to go: regions named outright, plus the regions of any
 * seeded cities named (other than where they start). One region scopes the
 * planner; several are reported back, since the planner scopes to one.
 */
export function parseRegions(
  text: string,
  ctx: Pick<DescribeContext, "regions" | "cities">,
): { slugs: string[]; names: string[] } {
  const slugs = new Set<string>();
  const names: string[] = [];
  for (const r of [...ctx.regions].sort((a, b) => b.name.length - a.name.length)) {
    if (mentions(text, r.name)) {
      slugs.add(r.slug);
      names.push(r.name);
    }
  }
  for (const c of ctx.cities) {
    if (c.regionSlug && mentions(text, c.name)) {
      slugs.add(c.regionSlug);
      names.push(c.name);
    }
  }
  return { slugs: [...slugs], names };
}

const INTEREST_LABEL: Record<Interest, string> = {
  nature: "nature",
  culture: "culture",
  food: "food",
  hidden_gem: "quieter places",
};

export function describeTrip(text: string, ctx: DescribeContext): InterpretedTrip {
  const clean = text.slice(0, 2000);
  const origin = parseOrigin(clean, ctx.originNames);
  // The origin is where they leave from, not somewhere to visit.
  const rest = origin ? clean.replace(origin.span, " ") : clean;
  const regions = parseRegions(rest, ctx);
  const { mode, several } = parseMode(clean);

  const result = validateInterpretation(
    {
      days: parseDays(clean),
      origin: origin?.name ?? null,
      startDate: parseStartDate(clean, ctx.today),
      budget: parseBudget(clean),
      interests: parseInterests(clean),
      dietary: parseDietary(clean),
      mode,
      regionSlug: regions.slugs.length === 1 ? regions.slugs[0] : null,
    },
    { originNames: ctx.originNames, regionSlugs: ctx.regions.map((r) => r.slug) },
  );

  const p = result.prefill;
  const parts = [
    p.days ? `${p.days} day${p.days === 1 ? "" : "s"}` : null,
    p.origin ? `from ${p.origin}` : null,
    result.regionSlug ? `in ${ctx.regions.find((r) => r.slug === result.regionSlug)?.name}` : null,
    p.startDate
      ? `starting ${new Date(`${p.startDate}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}`
      : null,
    p.mode ? `by ${p.mode === "flight" ? "air" : p.mode === "bike" ? "motorbike" : p.mode}` : null,
    p.budget ? `about ₹${p.budget.toLocaleString("en-IN")}` : null,
    p.dietary,
    p.interests.length > 0 ? `for ${p.interests.map((i) => INTEREST_LABEL[i]).join(", ")}` : null,
  ].filter(Boolean);

  const notes: string[] = [];
  if (several.length > 1) {
    notes.push(`You mentioned more than one way of travelling (${several.join(", ")}) — pick the main one below.`);
  }
  if (regions.slugs.length > 1) {
    notes.push(`You named places in several states (${[...new Set(regions.names)].join(", ")}) — tick the places you want below.`);
  }
  if (!p.origin) notes.push("Add where you're starting from below.");

  const understood =
    parts.length > 0
      ? `We read: ${parts.join(" · ")}.${notes.length ? " " + notes.join(" ") : ""}`
      : "We couldn't pick out any details from that — fill in the form below.";

  return { ...result, understood: understood.slice(0, 400) };
}
