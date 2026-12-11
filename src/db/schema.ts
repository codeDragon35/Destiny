import {
  date,
  geometry,
  jsonb,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth-schema";

/**
 * Coordinates are stored as PostGIS geometry(Point,4326) in [lng, lat] order.
 * Distance/radius queries cast to ::geography so results come back in metres.
 */
const point = (name: string) => geometry(name, { type: "point", srid: 4326 });

export const tripInterest = pgEnum("trip_interest", [
  "nature",
  "culture",
  "food",
  "hidden_gem",
]);

export const collectibleKind = pgEnum("collectible_kind", [
  "stamp",
  "passport",
  "souvenir",
  "book",
  "badge",
]);

export const activityEffort = pgEnum("activity_effort", ["easy", "moderate", "hard"]);

export const placeKind = pgEnum("place_kind", [
  "attraction",
  "nature",
  "culture",
  "food",
  "hidden_gem",
]);

export const countries = pgTable(
  "countries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // ISO 3166-1 alpha-2, e.g. "CN".
    code: text("code").notNull(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    summary: text("summary"),
    emoji: text("emoji"),
    imageUrl: text("image_url"),
    imageCredit: text("image_credit"),
    /** Cultural motif key driving country-specific decoration, e.g. "dragon". */
    motif: text("motif"),
    // Exact Wikidata entity; avoids ambiguous name search when resolving photos.
    wikidataId: text("wikidata_id"),
    photoFetchedAt: timestamp("photo_fetched_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("countries_code_idx").on(t.code),
    uniqueIndex("countries_slug_idx").on(t.slug),
  ],
);

/** State / province / prefecture. India has 28 states; China has provinces. */
export const regions = pgTable(
  "regions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    countryId: uuid("country_id")
      .notNull()
      .references(() => countries.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    /** What the country calls this tier: "state", "province", "prefecture", "region". */
    kind: text("kind").notNull(),
    summary: text("summary"),
    wikidataId: text("wikidata_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("regions_country_slug_idx").on(t.countryId, t.slug)],
);

export const cities = pgTable(
  "cities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    countryId: uuid("country_id")
      .notNull()
      .references(() => countries.id, { onDelete: "cascade" }),
    regionId: uuid("region_id").references(() => regions.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    summary: text("summary"),
    location: point("location").notNull(),
    /** Metres above sea level; 1,000m+ counts as hill country for road costing. */
    elevationM: integer("elevation_m"),
    imageUrl: text("image_url"),
    imageCredit: text("image_credit"),
    // Exact Wikidata entity; avoids ambiguous name search when resolving photos.
    wikidataId: text("wikidata_id"),
    photoFetchedAt: timestamp("photo_fetched_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("cities_country_slug_idx").on(t.countryId, t.slug),
    index("cities_region_idx").on(t.regionId),
    index("cities_location_idx").using("gist", t.location),
  ],
);

export const places = pgTable(
  "places",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cityId: uuid("city_id")
      .notNull()
      .references(() => cities.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    kind: placeKind("kind").notNull(),
    summary: text("summary"),
    location: point("location").notNull(),
    imageUrl: text("image_url"),
    imageCredit: text("image_credit"),
    // Exact Wikidata entity; avoids ambiguous name search when resolving photos.
    wikidataId: text("wikidata_id"),
    photoFetchedAt: timestamp("photo_fetched_at", { withTimezone: true }),
    // Typical visit length, used later by the Trip Planner Agent for day packing.
    visitMinutes: integer("visit_minutes"),
    /** Months (1-12) worth visiting in; null when the place has no genuine season. */
    bestMonths: smallint("best_months").array(),
    seasonNote: text("season_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("places_city_slug_idx").on(t.cityId, t.slug),
    index("places_location_idx").using("gist", t.location),
    index("places_kind_idx").on(t.kind),
  ],
);

/** What you can actually do at a place: the hike, or just the viewpoint. */
export const activities = pgTable(
  "activities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    placeId: uuid("place_id")
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    summary: text("summary"),
    effort: activityEffort("effort").notNull().default("easy"),
    /** Drives day packing, so a hike and a viewpoint fill the day differently. */
    minutes: integer("minutes").notNull(),
    /** Local currency; null when free. */
    cost: integer("cost"),
    bestTime: text("best_time"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("activities_place_slug_idx").on(t.placeId, t.slug)],
);

export const trips = pgTable(
  "trips",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    countryId: uuid("country_id")
      .notNull()
      .references(() => countries.id, { onDelete: "cascade" }),
    /** Null when planned signed out — editable by anyone with the link. */
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    days: integer("days").notNull(),
    startDate: date("start_date"),
    interests: tripInterest("interests").array().notNull(),
    dietary: text("dietary"),
    budget: integer("budget"),
    /** Regions the traveller chose to visit; empty means the whole country. */
    regionIds: uuid("region_ids").array(),
    /** Specific places the traveller picked; empty means "anything in scope". */
    placeIds: uuid("place_ids").array(),
    /** Chosen activity per place; empty means the default for that place. */
    activityIds: uuid("activity_ids").array(),
    /**
     * Secret for the co-traveller invite link; null when sharing is off.
     * Rotating it revokes every link already sent.
     */
    inviteToken: text("invite_token"),
    /** Generated plan: [{ day, placeIds[] }]. Denormalised so a saved trip is stable. */
    plan: jsonb("plan").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("trips_slug_idx").on(t.slug), index("trips_user_idx").on(t.userId)],
);

export const collectibles = pgTable(
  "collectibles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    placeId: uuid("place_id")
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    kind: collectibleKind("kind").notNull(),
    description: text("description"),
    /** Where to physically obtain it, e.g. "Visitor centre, east gate". */
    whereToGet: text("where_to_get"),
    /** Local currency minor units; null when free. */
    cost: integer("cost"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("collectibles_place_slug_idx").on(t.placeId, t.slug),
    index("collectibles_kind_idx").on(t.kind),
  ],
);

/** One row per thing ticked off on a trip: either a place visited or a collectible obtained. */
export const tripProgress = pgTable(
  "trip_progress",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    placeId: uuid("place_id").references(() => places.id, { onDelete: "cascade" }),
    collectibleId: uuid("collectible_id").references(() => collectibles.id, {
      onDelete: "cascade",
    }),
    collectedAt: timestamp("collected_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("trip_progress_place_idx").on(t.tripId, t.placeId),
    uniqueIndex("trip_progress_collectible_idx").on(t.tripId, t.collectibleId),
  ],
);

/** Seasonal happenings at a place. Months may wrap the new year (Dec–Feb). */
export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    placeId: uuid("place_id")
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description"),
    startMonth: smallint("start_month").notNull(),
    startDay: smallint("start_day"),
    endMonth: smallint("end_month"),
    endDay: smallint("end_day"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("events_place_slug_idx").on(t.placeId, t.slug),
    index("events_month_idx").on(t.startMonth),
  ],
);

/** A traveller's photo or note from a trip. */
export const memories = pgTable(
  "memories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    placeId: uuid("place_id").references(() => places.id, { onDelete: "set null" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    imagePath: text("image_path"),
    note: text("note"),
    tags: text("tags").array(),
    dayNumber: integer("day_number"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("memories_trip_idx").on(t.tripId)],
);

export const expenseCategory = pgEnum("expense_category", [
  "stay",
  "food",
  "transport",
  "entry",
  "shopping",
  "other",
]);

/**
 * What the traveller actually spent, logged as they go. Replaces a "spent so
 * far" figure that was the budget multiplied by days elapsed — a number that
 * looked like data and was not.
 */
export const expenses = pgTable(
  "expenses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    /** Who logged it; null when the trip is unowned and edited by link. */
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    dayNumber: integer("day_number"),
    category: expenseCategory("category").notNull(),
    /** Whole units of the trip's budget currency (rupees). */
    amount: integer("amount").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("expenses_trip_idx").on(t.tripId)],
);

/**
 * Co-travellers on a trip. The owner is `trips.user_id`; members join through
 * the trip's invite link and may edit progress, memories and spending.
 */
export const tripMembers = pgTable(
  "trip_members",
  {
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("trip_members_trip_user_idx").on(t.tripId, t.userId), index("trip_members_user_idx").on(t.userId)],
);

export const candidateStatus = pgEnum("candidate_status", ["pending", "promoted", "rejected"]);

/**
 * A place a traveller reported that we do not list. Never joined into `places`
 * by the app and never shown to other travellers: one report is an anecdote.
 * Moderators see reports clustered by distance, and promotion to `places` is a
 * human step with the same Wikidata verification every seeded place gets.
 */
export const placeCandidates = pgTable(
  "place_candidates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    countryId: uuid("country_id").references(() => countries.id, { onDelete: "set null" }),
    tripId: uuid("trip_id").references(() => trips.id, { onDelete: "set null" }),
    /** What the traveller called it — a search string, not an identity. */
    name: text("name").notNull(),
    note: text("note"),
    /** "You can collect something here", as reported. Unverified. */
    collectibleHint: text("collectible_hint"),
    location: point("location"),
    imagePath: text("image_path"),
    status: candidateStatus("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("place_candidates_location_idx").using("gist", t.location),
    index("place_candidates_status_idx").on(t.status),
  ],
);
