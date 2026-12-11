import { sql } from "drizzle-orm";
import { client, db } from "./client";
import type { SeedCountry } from "./seed-data/types";
import china from "./seed-data/china";
import japan from "./seed-data/japan";
import india from "./seed-data/india";
import italy from "./seed-data/italy";

const COUNTRIES: SeedCountry[] = [china, japan, india, italy];

const textArray = (values: string[]) =>
  values.length > 0
    ? sql`ARRAY[${sql.join(values.map((v) => sql`${v}`), sql`, `)}]::text[]`
    : sql`ARRAY[]::text[]`;

/**
 * Upserts a country and everything under it, keyed on the natural slugs, so
 * re-seeding keeps every row's id. It used to delete the country and insert it
 * again — and the cascade took every trip, memory, expense and co-traveller
 * with it, since trips reference the country and plans reference place ids.
 * Rows no longer in the seed files are pruned; a cached photo is dropped only
 * when the row's Wikidata entity changes.
 */
async function seedCountry(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  country: SeedCountry,
) {
  const [inserted] = await tx.execute<{ id: string }>(sql`
    INSERT INTO countries (code, name, slug, summary, emoji, wikidata_id, motif)
    VALUES (
      ${country.code},
      ${country.name},
      ${country.slug},
      ${country.summary},
      ${country.emoji},
      ${country.wikidataId},
      ${country.motif ?? null}
    )
    ON CONFLICT (code) DO UPDATE SET
      name = EXCLUDED.name,
      slug = EXCLUDED.slug,
      summary = EXCLUDED.summary,
      emoji = EXCLUDED.emoji,
      motif = EXCLUDED.motif,
      image_url = CASE WHEN countries.wikidata_id IS DISTINCT FROM EXCLUDED.wikidata_id THEN NULL ELSE countries.image_url END,
      image_credit = CASE WHEN countries.wikidata_id IS DISTINCT FROM EXCLUDED.wikidata_id THEN NULL ELSE countries.image_credit END,
      photo_fetched_at = CASE WHEN countries.wikidata_id IS DISTINCT FROM EXCLUDED.wikidata_id THEN NULL ELSE countries.photo_fetched_at END,
      wikidata_id = EXCLUDED.wikidata_id
    RETURNING id
  `);
  const countryId = inserted.id;

  const regionIds = new Map<string, string>();
  for (const region of country.regions ?? []) {
    const [row] = await tx.execute<{ id: string }>(sql`
      INSERT INTO regions (country_id, name, slug, kind, summary, wikidata_id)
      VALUES (
        ${countryId},
        ${region.name},
        ${region.slug},
        ${region.kind},
        ${region.summary ?? null},
        ${region.wikidataId ?? null}
      )
      ON CONFLICT (country_id, slug) DO UPDATE SET
        name = EXCLUDED.name,
        kind = EXCLUDED.kind,
        summary = EXCLUDED.summary,
        wikidata_id = EXCLUDED.wikidata_id
      RETURNING id
    `);
    regionIds.set(region.slug, row.id);
  }

  for (const city of country.cities) {
    const [insertedCity] = await tx.execute<{ id: string }>(sql`
      INSERT INTO cities (country_id, region_id, name, slug, summary, location, elevation_m, wikidata_id)
      VALUES (
        ${countryId},
        ${city.region ? (regionIds.get(city.region) ?? null) : null},
        ${city.name},
        ${city.slug},
        ${city.summary},
        ST_SetSRID(ST_MakePoint(${city.lng}, ${city.lat}), 4326),
        ${city.elevationM ?? null},
        ${city.wikidataId ?? null}
      )
      ON CONFLICT (country_id, slug) DO UPDATE SET
        region_id = EXCLUDED.region_id,
        name = EXCLUDED.name,
        summary = EXCLUDED.summary,
        location = EXCLUDED.location,
        elevation_m = EXCLUDED.elevation_m,
        image_url = CASE WHEN cities.wikidata_id IS DISTINCT FROM EXCLUDED.wikidata_id THEN NULL ELSE cities.image_url END,
        image_credit = CASE WHEN cities.wikidata_id IS DISTINCT FROM EXCLUDED.wikidata_id THEN NULL ELSE cities.image_credit END,
        photo_fetched_at = CASE WHEN cities.wikidata_id IS DISTINCT FROM EXCLUDED.wikidata_id THEN NULL ELSE cities.photo_fetched_at END,
        wikidata_id = EXCLUDED.wikidata_id
      RETURNING id
    `);
    const cityId = insertedCity.id;

    for (const place of city.places) {
      const [insertedPlace] = await tx.execute<{ id: string }>(sql`
        INSERT INTO places (
          city_id, name, slug, kind, summary, location, visit_minutes,
          wikidata_id, best_months, season_note
        )
        VALUES (
          ${cityId},
          ${place.name},
          ${place.slug},
          ${place.kind},
          ${place.summary},
          ST_SetSRID(ST_MakePoint(${place.lng}, ${place.lat}), 4326),
          ${place.visitMinutes},
          ${place.wikidataId ?? null},
          ${
            place.bestMonths
              ? sql`ARRAY[${sql.join(place.bestMonths.map((m) => sql`${m}`), sql`, `)}]::smallint[]`
              : null
          },
          ${place.seasonNote ?? null}
        )
        ON CONFLICT (city_id, slug) DO UPDATE SET
          name = EXCLUDED.name,
          kind = EXCLUDED.kind,
          summary = EXCLUDED.summary,
          location = EXCLUDED.location,
          visit_minutes = EXCLUDED.visit_minutes,
          best_months = EXCLUDED.best_months,
          season_note = EXCLUDED.season_note,
          image_url = CASE WHEN places.wikidata_id IS DISTINCT FROM EXCLUDED.wikidata_id THEN NULL ELSE places.image_url END,
          image_credit = CASE WHEN places.wikidata_id IS DISTINCT FROM EXCLUDED.wikidata_id THEN NULL ELSE places.image_credit END,
          photo_fetched_at = CASE WHEN places.wikidata_id IS DISTINCT FROM EXCLUDED.wikidata_id THEN NULL ELSE places.photo_fetched_at END,
          wikidata_id = EXCLUDED.wikidata_id
        RETURNING id
      `);
      const placeId = insertedPlace.id;

      for (const ev of place.events ?? []) {
        await tx.execute(sql`
          INSERT INTO events (place_id, name, slug, description, start_month, start_day, end_month, end_day)
          VALUES (
            ${placeId},
            ${ev.name},
            ${ev.slug},
            ${ev.description},
            ${ev.startMonth},
            ${ev.startDay ?? null},
            ${ev.endMonth ?? null},
            ${ev.endDay ?? null}
          )
          ON CONFLICT (place_id, slug) DO UPDATE SET
            name = EXCLUDED.name,
            description = EXCLUDED.description,
            start_month = EXCLUDED.start_month,
            start_day = EXCLUDED.start_day,
            end_month = EXCLUDED.end_month,
            end_day = EXCLUDED.end_day
        `);
      }
      await tx.execute(sql`
        DELETE FROM events WHERE place_id = ${placeId}
          AND NOT (slug = ANY(${textArray((place.events ?? []).map((e) => e.slug))}))
      `);

      for (const act of place.activities ?? []) {
        await tx.execute(sql`
          INSERT INTO activities (place_id, name, slug, summary, effort, minutes, cost, best_time)
          VALUES (
            ${placeId},
            ${act.name},
            ${act.slug},
            ${act.summary},
            ${act.effort ?? "easy"}::activity_effort,
            ${act.minutes},
            ${act.cost ?? null},
            ${act.bestTime ?? null}
          )
          ON CONFLICT (place_id, slug) DO UPDATE SET
            name = EXCLUDED.name,
            summary = EXCLUDED.summary,
            effort = EXCLUDED.effort,
            minutes = EXCLUDED.minutes,
            cost = EXCLUDED.cost,
            best_time = EXCLUDED.best_time
        `);
      }
      await tx.execute(sql`
        DELETE FROM activities WHERE place_id = ${placeId}
          AND NOT (slug = ANY(${textArray((place.activities ?? []).map((a) => a.slug))}))
      `);

      for (const item of place.collectibles ?? []) {
        await tx.execute(sql`
          INSERT INTO collectibles (place_id, name, slug, kind, description, where_to_get, cost)
          VALUES (
            ${placeId},
            ${item.name},
            ${item.slug},
            ${item.kind}::collectible_kind,
            ${item.description},
            ${item.whereToGet},
            ${item.cost ?? null}
          )
          ON CONFLICT (place_id, slug) DO UPDATE SET
            name = EXCLUDED.name,
            kind = EXCLUDED.kind,
            description = EXCLUDED.description,
            where_to_get = EXCLUDED.where_to_get,
            cost = EXCLUDED.cost
        `);
      }
      await tx.execute(sql`
        DELETE FROM collectibles WHERE place_id = ${placeId}
          AND NOT (slug = ANY(${textArray((place.collectibles ?? []).map((c) => c.slug))}))
      `);
    }

    await tx.execute(sql`
      DELETE FROM places WHERE city_id = ${cityId}
        AND NOT (slug = ANY(${textArray(city.places.map((p) => p.slug))}))
    `);
  }

  // Prune what left the seed files. Cities before regions, since a city's
  // region is only set null, not cascaded.
  await tx.execute(sql`
    DELETE FROM cities WHERE country_id = ${countryId}
      AND NOT (slug = ANY(${textArray(country.cities.map((c) => c.slug))}))
  `);
  await tx.execute(sql`
    DELETE FROM regions WHERE country_id = ${countryId}
      AND NOT (slug = ANY(${textArray((country.regions ?? []).map((r) => r.slug))}))
  `);
}

async function main() {
  await db.transaction(async (tx) => {
    for (const country of COUNTRIES) await seedCountry(tx, country);
  });

  for (const country of COUNTRIES) {
    const places = country.cities.reduce((n, c) => n + c.places.length, 0);
    const regions = country.regions?.length ?? 0;
    const collectibles = country.cities.reduce(
      (n, c) => n + c.places.reduce((m, p) => m + (p.collectibles?.length ?? 0), 0),
      0,
    );
    const activities = country.cities.reduce(
      (n, c) => n + c.places.reduce((m, p) => m + (p.activities?.length ?? 0), 0),
      0,
    );
    const events = country.cities.reduce(
      (n, c) => n + c.places.reduce((m, p) => m + (p.events?.length ?? 0), 0),
      0,
    );
    console.log(
      `${country.emoji} ${country.name}: ${regions} regions, ${country.cities.length} cities, ` +
        `${places} places, ${activities} activities, ${collectibles} collectibles, ${events} events`,
    );
  }

  await client.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
