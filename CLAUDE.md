# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

Discover → plan → experience → remember is built end to end on PostgreSQL + PostGIS, seeded with four
countries: India (all 36 states and union territories, 129 cities, ~445 places), China, Japan and Italy.
Optional AI (Claude) reads free-text trip descriptions and writes itinerary notes; everything works without it.

## What is not built

The product concept below describes the target, not the current state. Notably absent:

- **AI is narrow on purpose.** It interprets a description into planner settings and narrates a finished
  plan; it never chooses places, lodging or restaurants. No agent orchestrator or tool layer yet.
- **No lodging or restaurant data**, so dietary needs reach only the AI's dish suggestions.
- **Memories accept photos and notes only** — no video, no tickets.
- **The passport is digital only** — no print ordering, no photo competition (both blocked on decisions
  below), and no passport-without-itinerary flow.
- **No fares.** Train fares are computable (`docs/fares-and-expansion.md`) but the per-km rates are unverified.
- **Travel mode is trip-wide**, not per leg, and there are no seasonal road closures.
- No background job queue (AI notes run in `after()`), no Sentry/OpenTelemetry.

## Commands

```bash
npm run db:up        # start Postgres (PostGIS) + Redis via Docker
npm run db:generate  # regenerate SQL migration after editing src/db/schema.ts
npm run db:migrate   # apply migrations (also enables the postgis extension)
npm run db:seed      # load China seed data; idempotent, re-runnable
npm run dev          # Next.js dev server on :3000
npm run typecheck    # tsc --noEmit
npm run lint
npm test             # vitest: planner, months, access, prefill, expenses, AI output validation, etc.
```

`docker compose --profile app up` additionally builds and runs the app itself; plain `docker compose up`
starts only the databases, which is what day-to-day development wants alongside `npm run dev`.

**Redis is an optional cache, never a dependency.** `src/modules/media/cache.ts` degrades every call to a
miss when `REDIS_URL` is unset or Redis is down, so the app works either way — which also means a silently
missing `REDIS_URL` looks identical to a working cache with zero hits. Check `redis-cli DBSIZE` before
concluding caching is broken.

**The Postgres pool is cached on `globalThis`** (`src/db/client.ts`). Next.js re-evaluates modules on hot
reload, so a plain `postgres(...)` at module scope opens a fresh pool on every file save while the old ones
linger — a long editing session exhausts Postgres's 100-connection default and every page starts failing
with `sorry, too many clients already`. If it happens anyway, `docker compose restart postgres` clears it.
Standalone scripts (`npx tsx`) must call `await sql.end()`, or each run leaks its own pool.

Host ports are **5433** (Postgres) and **6380** (Redis), not the defaults — this machine already runs a
local Postgres on 5432. `DATABASE_URL` overrides the default connection string; see `.env.example`.

**`db:seed` upserts; it never deletes a country.** It used to delete and re-insert each country, and the
cascade wiped every trip, memory, expense and co-traveller. It now upserts on the natural slugs so ids are
stable, prunes rows that left the seed files, and clears a cached photo only when the Wikidata id changes.
Keep it that way — plans store place ids.

**Migrations 0003–0014 were hand-written without snapshots.** `0015_schema_baseline` carries a full
snapshot (its SQL is a no-op), so `db:generate` now diffs correctly. `drizzle.config.ts` includes
`auth-schema.ts`; every table, including `events` and `memories`, is defined in `src/db/schema.ts`.

## Environment

| Variable | Effect when unset |
| --- | --- |
| `ANTHROPIC_API_KEY` | AI features hidden; the rules-based planner works alone |
| `REDIS_URL` | Cache misses; rate limits count per process instead of globally |
| `ADMIN_EMAILS` | Comma-separated moderators for `/admin/candidates`; unset means nobody |
| `AUTH_TRUST_HOST` / `AUTH_URL` | `next start` refuses sign-in with `UntrustedHost` (Vercel sets this itself) |

## Describing a trip and itinerary notes — free, no AI

**"Tell us about your trip"** is read by plain rules (`src/modules/trip/describe.ts`): day counts ("ten
quiet days", "a fortnight", "5 nights" = 6 days), rupee budgets (needs ₹/Rs/lakh/k so "10 days" is never
money), months ("in March" = next March; "may" only after in/during/…), one travel mode (several → ask),
diets ("non-veg" is not vegetarian), interest keywords, the origin only after a cue ("from Delhi"), and a
region from named states or cities. It feeds the same validator and URL prefill the AI path uses. City
names that are ordinary words (Puri, Mon) only match when capitalised.

**Itinerary notes** (`notes.ts`, loaded by `notes-data.ts` for both the itinerary and the day view) come only
from stored data: altitude on the first day above 2,500 m with the climb from the previous stop, mountain
road advice, mornings lost to travel, full and light days, the journey home, and an "At a glance" overview
(route, road days, highest stop, off-season count, catchable events, collectibles). They never restate the
per-place "Better in" and ✦ lines, and say nothing where data is missing.

## AI (`src/modules/ai/`) — off unless `ANTHROPIC_API_KEY` is set

Claude (`claude-opus-5-5`, structured outputs via Zod, server-side refusal fallback) does two jobs:
`interpretTrip` turns "ten quiet days from Delhi, vegetarian, ₹1 lakh" into planner settings, and
`narrateItinerary` writes an overview, a note per day and a dish per city after a trip is saved.

- **The model proposes, the app decides.** Every output goes through `validate.ts`: origins must be seeded
  cities, regions must exist, day notes must match plan days. Interpretation lands in the URL prefill
  (`modules/trip/prefill.ts`), which the same validator guards for the guide's chips.
- **AI never changes the plan.** Notes are stored at `trips.plan.narrative`, shown labelled as AI-written,
  and forbidden from naming restaurants, hotels or prices — the app cannot verify those.
- Interpretation is rate-limited (`aiInterpret`, 10/hour/caller): each call costs money.

## Offline (`public/sw.js`)

Registered in production builds only (in dev it would serve stale chunks). Trip pages are network-first and
cached; static assets, photos and map outlines are cache-first; RSC payloads are never cached. "Save for
offline" on a trip pre-fetches every day view and the photos they reference. Test offline by stopping the
server — Puppeteer's `setOfflineMode` does not reliably cut off the worker's own fetches.

## Spending, weather and practical info

- **Spending is logged, never estimated.** `expenses` holds what the traveller entered on the today view;
  the guide's budget split is labelled a rule of thumb and follows the travel mode (no "flights" on a
  motorbike trip).
- **Weather** comes from Open-Meteo (no key; only coordinates leave the server), cached an hour.
- **Before you go** (`src/lib/practical.ts`) holds stable facts only — currency, emergency numbers, plugs,
  side of the road. Visa rules depend on nationality and change, so it links the official source instead.

## Co-travellers and reported places

- **Sharing**: the owner creates an invite link (`trips.invite_token`); a signed-in person who presses
  "Join" becomes a `trip_members` row and can edit. Joining is a POST, never a side effect of opening the
  link. Rotating the token revokes old links. `canEditTrip(owner, viewer, isMember)` is the single rule.
- **Reported places** (`place_candidates`) implement "Places we do not have" below: private to the
  reporter, clustered by distance for moderators, and "promote" only records a decision — seeding with a
  verified QID is still manual.

## Uploads

`storeImage` checks the file's magic bytes against its declared type, and `/api/uploads` sends `nosniff`
plus a sandboxing CSP. Avatars are `users.image` pointing at an upload; `Avatar` refuses any other URL.

## Geospatial conventions

Coordinates live in PostGIS `geometry(Point,4326)` columns via Drizzle's native `geometry` helper
(`point()` in `src/db/schema.ts`). Three rules that are easy to get wrong:

- **Order is [lng, lat]**, not [lat, lng]. `ST_MakePoint(lng, lat)`; read back with `ST_X` = lng, `ST_Y` = lat.
- **Always wrap in `ST_SetSRID(..., 4326)`** when constructing points — `ST_MakePoint` alone returns SRID 0
  and the insert will be rejected.
- **Cast `location::geography` for distance/radius** queries so `ST_Distance`/`ST_DWithin` return metres.
  Without the cast you get degrees, which are meaningless as distances.

Do not hand-edit files in `drizzle/` — they are generated. If a generated type comes out wrong, fix the
column definition in `src/db/schema.ts` and regenerate.

## Theme — Route-map design system

Redesigned December 2026 with the frontend-design plugin, replacing the cream-and-clay "Organic" theme of
`design-mockups/` (the plugin flags that palette as a generic AI default, and photos were washed out to match
it). The idea is a **railway route map**: a trip is drawn as a line with stations, and that one element leads
every trip page (`RouteLine`, the day list's vertical rail, the sample route on the home page).

| Token | Hex | Use |
| --- | --- | --- |
| `paper` / `cream` | `#FFFFFF` | Page ground, cards |
| `surface` | `#F2F2EF` | Inputs, inset panels |
| `ink` | `#16181B` | Body text, headlines |
| `forest` | `#123F7A` | Route blue: structure, rails, sidebar, globe panel |
| `clay` | `#C24E0C` | Signal orange: primary action, stations, leg times |
| `sage` | `#1E8C5A` | Go-green |

Token *names* were kept so every page restyles from `tailwind.config.ts`; ramps `neutral-*`, `accent-*`
(orange) and `leaf-*` (green) follow. Radii are signage-small (4/8/16px).

**Typography**: Overpass (drawn from US highway signage) for everything; headings at 800–900 weight with
tight tracking. **No all-caps labels and no middle-dot detail strings** — write plain phrases ("256 km, 4.7 h").
The passport keeps its stamp lettering, which is authentic there.

**Photography is shown at full colour** (`.washed` is now only a touch of contrast). Heroes use a black
bottom gradient, never a colour tint, and `.hero-kicker` forces back links and counts white on any photo.

**Accent colour is per country**, keyed by motif via `src/lib/accent.ts`. Event cards take their tone from
what the event *is* (`src/lib/event-tone.ts`).

**Motifs keep moving.** Each draws itself in once, then loops forever. A motif that animates once and
freezes reads as broken — verify with `getComputedStyle(el).transform` sampled twice, not by eye.

## Globe

The home page is a `react-globe.gl` / Three.js globe (`src/components/Globe.tsx`), loaded through
`GlobeShell.tsx` with `dynamic(..., { ssr: false })` — Three.js touches `window`, so it must never render on
the server. That indirection is also what keeps Three.js out of the initial bundle (home page is ~1.4 kB /
108 kB First Load); import `Globe` directly and you lose that.

- Country shapes come from `public/geo/countries.geojson` — Natural Earth 110m, stripped to `code` + `name` +
  geometry and rounded to 2dp (819 KB → 169 KB). Regenerate rather than hand-edit if it needs changing.
- Countries are matched to the DB by **ISO 3166-1 alpha-2** (`ISO_A2` → `countries.code`). Seeded countries
  render in jade and are clickable; the rest are grey and inert.
- The camera opens on the centroid of the first available country's cities (`ST_Centroid(ST_Collect(...))` in
  `listCountries`), not the 0°/0° default — otherwise the only clickable country faces away from the user.
- The globe canvas is not keyboard-accessible, so the bottom nav carries a plain `<Link>` per country as an
  equivalent path. Keep it in step with what the globe offers.

**WebGL is not guaranteed.** `GlobeShell` probes for a context before loading Three.js and, failing that,
renders the same countries as plain links — GPU access is disabled by policy on plenty of machines, and in
sandboxed or headless Chrome, which reports `Could not create a WebGL context, VENDOR = 0xffff` only after
Three.js has already failed and left the panel blank. It also listens for `webglcontextlost` and falls back
the same way, since a context can die after a good start and Three.js does not recover on its own. Test the
fallback by launching Chrome with `--disable-gpu --disable-software-rasterizer`.

Props that take a Three.js object must be real instances, not object literals — `globeMaterial` is disposed
on unmount, so a plain `{ color, opacity }` crashes with `material.dispose is not a function` the moment you
navigate away. Build it with `new MeshPhongMaterial(...)` in a `useMemo`. Resist `as never`/`as any` on these
props; the cast is what hides the error until runtime.

**Testing globe clicks:** Three.js's raycaster treats an instantaneous press+release as a drag, so
`page.mouse.click()` in Puppeteer silently does nothing. Use `mouse.down()` → ~80ms pause → `mouse.up()`, and
allow ~4-5s for the transition before concluding it failed.

## Visual design

Pages are editorial, not utilitarian: a photo hero with oversized type, an asymmetric card grid (the first
card spans full width), per-category colour, and hover lift. Keep that register when adding pages — a plain
uniform card grid reads as a database table and was explicitly rejected.

- **Photos** come from Wikimedia Commons via Wikidata (`src/modules/media/wikimedia.ts`) — no API key, no
  usage cost. They are served through `/api/image`, which refetches with a descriptive `User-Agent`:
  Wikimedia answers hotlinking browsers with a ~2KB placeholder JPEG rather than an error, so images look
  silently broken if the page links `commons.wikimedia.org` directly. The proxy only accepts
  `https://commons.wikimedia.org/wiki/Special:FilePath/` URLs, never an arbitrary host. Each row caches its resolved `image_url` and `photo_fetched_at`, so a warm row makes no network
  call; refresh is every 30 days. A subject with no image records the attempt so it is not retried per render.
- **Always seed `wikidata_id` for new places.** Photos resolve *only* by explicit QID — name search is
  ambiguous and silently returns the wrong subject ("Muslim Quarter" → *Jerusalem*, "Jingshan Park" → an
  entity meaning "inauguration"), so that fallback was removed after it shipped a Jerusalem photo to a Xi'an
  place. Look the QID up and verify its label before adding it; a row without one shows a gradient, which is
  the correct outcome.
- **The country map carries a traveller.** A dot traces the states that actually have places, so the map
shows at a glance where the guide can take you. It rides a CSS `offset-path` (Motion Path) — no GSAP, no
Lottie; see `docs/route-animation-research.md` for why. Two things that are easy to get wrong: the path
must be a `path()` string (a `<polyline>` will not do), and the travelling element lives *inside* the SVG
so `offset-path` shares the viewBox coordinate space rather than needing to be scaled to the rendered size.
The keyframes are stepped, not linear, so the dot dwells at each state — a constant glide reads as a
loading spinner.

**Motion** is progressive enhancement only. `Reveal` no longer animates or hides anything: it used to
  hide cards below the fold until an IntersectionObserver fired, and when it never fired a city page showed
  two of its three places. Keep content visible by default.

**Loading feedback is a plane on the route line**, in three places, all still under `prefers-reduced-motion`:
  - `NavigationProgress` (root layout): a plane crossing a line along the top from any same-site link click
    until the URL changes. It reads `useSearchParams`, so it sits in its own `<Suspense>`.
  - `loading.tsx` → `PlaneLoader`: a plane flying an arc between two stations while a page renders. Next
    shows it instantly only in production (it is prefetched); in `next dev` it appears late or not at all.
  - `SubmitButton`: every form's submit button shows a hopping plane and a "doing it" label ("Building your
    itinerary…") and disables itself via `useFormStatus`. It must sit inside the form it submits; use it for
    any new form.
- Tailwind cannot see interpolated class names: `group-hover:${x}` silently produces no CSS. Store complete
  class strings (see the `KIND` map in the city page) instead of building them from fragments.

## Collectibles

Step 4 of the product journey — the "special things" a traveller would otherwise miss. `collectibles` hang
off a place (`src/modules/souvenir/queries.ts`) and surface in two places: a "Don't miss" section on the city
page, and inline under each place in a generated itinerary, so the plan says what to collect and where.

Seed data lives in `src/db/seed-data/<country>.ts`, one file per country, collected in `seed.ts`. Adding a
country is a new file plus one array entry.

## Regions

The hierarchy is **country → region → city → place**. `regions` holds whatever tier the country uses —
India's 28 states, China's provinces and municipalities — with `kind` naming it ("state", "province",
"prefecture", "union territory") so the UI can say the right word.

A country may list **every** region even where nothing is mapped beneath it. India lists all 28 states; the
country page shows mapped ones in clay and the rest faded, which tells a user what exists versus what we
have verified. `cities.region_id` is nullable, so a city without a region still works.

## Sourcing data from Wikidata

**Prefer the REST API (`wbsearchentities` / `wbgetentities`) over SPARQL for bulk lookups.** The SPARQL
endpoint at `query.wikidata.org` is aggressively rate-limited — during one outage it dropped to **1 request
per minute**, which makes a 28-state fetch impossible. The REST API tolerates roughly 2 requests/second with
a descriptive `User-Agent`. SPARQL is still better for a handful of *precise* label matches, because it
returns descriptions in one shot; use it for disambiguation, not for volume.

**Verify every Wikidata QID against its label and description before seeding it.** Name search is actively
dangerous here: "Agra" returns a genus of insects, "Taj Mahal" a 1968 album, and plausible-looking guesses
resolved to a German band, a French commune, a Swedish novelist, a tape dispenser, a galaxy and a French
railway station. "Agra" is a genus of insects; "The Bund" is a Russian political party. The SPARQL endpoint
(`query.wikidata.org/sparql`) matching on `rdfs:label` with `wdt:P18` is far more reliable than
`wbsearchentities`, and returns descriptions you can check.

Seeded collectibles must be **real and verifiable** — a stamp table that does not exist sends someone
hunting for it on the day. Each carries `where_to_get` for that reason. Kinds are stamp / passport /
souvenir / book / badge.

## Auth

Auth.js v5 with email magic links (`src/auth.ts`), sessions in Postgres via the Drizzle adapter. Trips carry
`user_id`, and `/trips` lists a signed-in user's own trips.

- **No SMTP needed locally**: without `EMAIL_SERVER_HOST`, `sendVerificationRequest` prints the sign-in link
  to the server console instead of sending mail. Grab it from the dev log to sign in.
- `AUTH_SECRET` lives in `.env.local` (gitignored). `.env.example` documents it with a blank value.
- `next-auth@5 beta` pins `nodemailer` to **v7/v8** — installing v10 fails with an ERESOLVE conflict.
- Auth tables use Auth.js's own camelCase column names (`userId`, `sessionToken`, `emailVerified`), unlike
  the snake_case used everywhere else. They are defined separately in `src/db/auth-schema.ts`; do not
  "fix" the casing.

Trips planned while signed out still work and have a null `user_id` — anyone with the URL can open them.
`trip_progress` is likewise keyed by trip, not user.

## Journey Book / passport

**Pages change character with the place.** `src/lib/page-style.ts` picks a page treatment from the kinds of
place in a chapter — a nature-heavy state gets "Green pages" on pale leaf, a culture-heavy one "Stone pages"
on warm accent. One book design, different character per destination; do not fork it into separate designs.

**The passport records where the traveller went, not what the planner scheduled.** Both the collect page
and the passport build from `tripPlaceOptions(scheduled ∪ trip.placeIds)` — the union of days in the plan
and places the traveller chose. A full-day travel leg leaves its destination unscheduled, so a plan-only
list silently dropped Spiti Valley from a Spiti trip: the one place they went for could not be ticked and
never reached the book. A place offered but never scheduled is badged "Not in your plan".

A chapter whose place list is still empty is dropped rather than printed blank. Empty chapters also break
any place-keyed lookup — `regionsForCities` exists because `regionsForPlaces` printed "India · region" for
a city whose region the database knew perfectly well.

**A trip scoped to one or two regions titles itself after them** — "My Meghalaya Journey", not "My India
Journey". Chapters group by region, so a two-state trip reads as two sections.

**The passport is a booklet, not a scroll.** `PassportBook.tsx` opens on the cover alone, then shows two
leaves side by side as an open passport does, turned with arrow buttons or the left/right keys.

**A leaf holds a page's worth.** `PLACES_PER_LEAF` chunks a city's places across as many leaves as it
takes, numbered "Mumbai 1/2" in the folio and marked "continued" — a city with ten places otherwise built
one enormous page that scrolled far past the book around it. Collectibles print on the last sheet only, or
they repeat on every one. The leaf body also scrolls within itself and the leaf is capped to the viewport,
since `overflow: hidden` on the paper silently *clipped* anything that did not fit.

**One leaf per city, not per state.** A trip is usually scoped to one or two states already, so a state
page holding every city wastes the book — each city gets its own page, the way a real passport gives each
border its own stamp. The state is the leaf's kicker and the folio at the foot repeats state · city with
the page number, so a page read on its own still says where it is. `pageStyleFor` is applied per city too,
so a hill station and a desert valley in the same state print on different paper. The region tier word comes from `placeLocations`
(`regions.kind`), not `regionsForPlaces`, which returns only a name and so cannot say "union territory".

Only the *screen* is paged: a separate `print:block` branch emits every leaf so printing is unaffected.
Changing one without the other silently breaks the other surface.

**Print and share** come from `PassportActions`: printing uses the browser's own dialog, so "Save as PDF"
produces the book without shipping a PDF library. The `@media print` rules in `globals.css` drop the app
chrome and keep a chapter from splitting across sheets — keep `passport-page` and `passport-chapter` on the
right elements or printing breaks silently.

Two steps, deliberately separate:

1. `/trip/[slug]/collect` — the user ticks what they actually saw and collected.
2. `/trip/[slug]/passport` — the finished keepsake, **read-only**.

Keep that split. The passport is a reveal, so it must not contain checkboxes; editing happens on the collect
step and `setProgress` replaces the whole selection in one transaction. Progress lives in `trip_progress`,
keyed by trip — so a passport is shareable by URL and needs no login.

The passport carries place photos, a route map, animated stamps and sparkles. `RouteMap` draws the country
outline from the same `public/geo/countries.geojson` the globe uses and plots city coordinates from PostGIS —
no map library or API key. Its projection corrects for latitude (`cos(midLat)`), without which countries far
from the equator look horizontally stretched.

**Screenshotting the passport needs patience**: `.route-stop` markers start at `opacity: 0` with delays up to
~1.7s, and Wikimedia photos are ~1MB each. Wait for `networkidle2`, then for images to decode, then ~4s more —
otherwise the map looks empty and the cards look broken when they are both fine.

There is no auth yet, so **anyone with the URL can tick items**. That is fine for an unguessable slug and a
personal trip, but revisit it before trips belong to accounts.

**Memories (step 5)** are built: signed-in users add photos and notes on `/trip/[slug]/collect`, and they
appear in a "Your memories" section of the passport. Files are written to a gitignored `uploads/` directory
via `src/modules/media/storage.ts` and served through `/api/uploads/[name]`. Filenames are generated UUIDs,
never derived from user input, and both write and read validate the `<uuid>.<ext>` shape — swapping in S3/R2
later means changing only that module and the read route.

**Ownership** is decided in one place, `src/modules/trip/access.ts`. A trip with a null `user_id` (planned
while signed out) stays editable by anyone with the link, so older shareable trips keep working; an owned
trip is editable only by its owner. Check `canEdit` on render *and* again inside every server action — the
render is not a security boundary.

## Country motifs

`countries.motif` names a cultural decoration rendered by `src/components/Motif.tsx`: `dragon` (China),
`crane` (Japan), `peacock` (India), `laurel` (Italy). Each is an animated SVG that draws itself in. Adding a
country's motif means adding a case in that one component; the pages that render it do not change. The same
key also picks the ambient scale in `SoundToggle`, so a new motif needs an entry in both.

`motif` belongs to **countries only**. A careless edit once added `c.motif` to `listCitiesForCountry`, where
`c` aliases `cities`, and every country and passport page 500'd — beware shared table aliases when editing
these queries.

## Planned: regional music player

The synthesised WebAudio drone (`SoundToggle`) was **deleted** — generated tones per country were a gimmick
and sounded it. Do not reinstate it.

The replacement idea, not yet built: when a traveller selects a state, offer **that state's traditional
music** in a real player. Meghalaya gets Khasi music, Rajasthan gets Manganiyar, Kerala gets Sopana Sangeetam.
It belongs on region and city pages, tied to the same region tier the rest of the app uses.

Open questions before building it:
- **Licensing is the hard part.** Traditional recordings are not automatically free to stream. Prefer sources
  with explicit terms — Wikimedia Commons audio, Archive.org collections, or CC-licensed recordings — and
  store attribution alongside the track, the way `image_credit` works for photos.
- Keep it **opt-in and never autoplaying**, for the same reason the drone was: browsers block autoplay and
  unrequested sound is hostile.
- A state without a verified, licensed recording shows no player rather than a wrong or generic one — the
  same rule the photo pipeline follows.

## Planned: travellers as a source of data

Two ideas that share a mechanism — travellers already upload photos and notes as memories, and that content
is currently a private keepsake. Both turn it into something the whole app benefits from. Neither is built.

### Places we do not have

The seeded dataset will always trail where people actually go. A traveller who visits somewhere unmapped,
photographs it and names it is telling us about a gap: **that submission is the signal for what to seed
next**. The same is true of collectibles — the stamps and visitor passports we list come from what is
findable online, and a traveller who finds one at a place we never listed knows something we do not.

The shape: a memory can be attached to a **named place that does not exist yet**, capturing the name, a
photo, coordinates from the photo's EXIF or the device, and optionally "you can collect something here".
That becomes a *candidate*, not a place — a separate table, never joined into `places` by the app.

Rules this has to follow, all of which follow from how the seeded data already works:

- **Candidates are never shown as facts.** `CLAUDE.md` already insists seeded collectibles be real and
  verifiable, because sending someone hunting for a stamp table that does not exist wastes their day. A
  user-submitted one has had no such check. Show them as "a traveller reported…", clearly separated from
  verified data, or do not show them at all until reviewed.
- **Promotion to `places` is a human step**, with the same Wikidata QID verification every seeded place
  gets. The name a traveller types is a search string, and name search is exactly what shipped a Jerusalem
  photo to a Xi'an place.
- **Corroboration before confidence.** One report is an anecdote; several independent reports at the same
  coordinates are evidence. Cluster by distance (PostGIS makes this cheap) rather than by name string,
  since people will spell the same place many ways.
- **Moderation is not optional.** Anything user-submitted and publicly visible needs a report path and a
  way to take content down.

### Photo competition

Travellers who went to the same place compete on photographs: upload, others like, the highest-liked photo
wins and its author is **featured on the home page**. It gives the memories a reason to be public, and it
produces exactly the photography the app is short of — every place without a Wikidata QID currently renders
a gradient.

Open questions, the first two blocking:

- **A winning photo on the home page is a publishing decision.** It needs explicit consent at upload, and
  the right to take it down. A memory uploaded as a private keepsake must not silently become a public
  entry; competing is opt-in, per photo.
- **Voting invites gaming.** Likes from signed-in accounts only, one per user per photo, and a competition
  scoped to a place and a period so a single early entry cannot hold the page forever.
- Licensing: decide what the app is allowed to do with an entry beyond displaying it — in particular
  whether a winning photo can illustrate the place for everyone, which is the outcome most worth having.
- People photograph people. A featured photo needs the same care about identifiable faces that any
  published image does.

A related but distinct idea — uploading photos to get a passport *without* planning a trip, and ordering it
and other keepsakes in print — is written up in `docs/memory-books-and-print.md`. It shares the place
resolution described above, and would be the app's first paid surface.

Both ideas depend on **user avatars** below — a competition with two-letter initials as its leaderboard is
not much of a prize.

## User avatars

Built: upload on the profile page, shown in the sidebar, the mobile bottom bar and the co-traveller list.

## No page should feel flat

Every page carries the same devices, and a page missing them reads as unfinished — the itinerary shipped as
plain text blocks once and had to be rebuilt. A page needs:

- **Photography** — a `Hero` and per-item images, never text alone on a dark ground.
- **Animation** — `Reveal` on lists, `motif-float`, stamp and draw animations. All respect
  `prefers-reduced-motion`.
- **Sparkles** — `StarField` sits in the root layout as a fixed, `-z-10` backdrop on every page; `Sparkles`
  marks individual earned or seasonal items.
- **The country motif** — `Motif` renders the country's animated emblem. It needs the country row, so a page
  showing a trip must load it via `getCountryBySlug(trip.countrySlug)`.
- **The sound toggle**, wired to that same motif.

## Seasonality and events

Trips carry an optional `start_date`; its month drives two things in the itinerary:

- **Timing warnings** — a place whose `best_months` excludes the travel month shows "Better in ..." with its
  `season_note`. A July trip to China raises 8 warnings; an October one raises none.
- **Catchable events** — `events` rows are filtered to those overlapping the travel month, so an October trip
  surfaces autumn foliage while a July trip surfaces nothing.

City pages show all events regardless of date under "While you're there".

`monthInRange` handles ranges that **wrap the new year** (a Dec–Feb festival must match January). Keep that
behaviour if you touch it — the obvious `start <= m && m <= end` comparison silently breaks those events.

Seeded seasons and events must be **real**: sending someone to a festival that does not exist, or telling
them to avoid a month for no reason, is worse than saying nothing. Places without a genuine season simply
omit `best_months`.

## Trip planner

`src/modules/trip/planner.ts` is deliberately **rules-based, not an LLM** — it packs places into days
deterministically so the itinerary, schema and UI are testable without an API key or per-request cost. The
LLM-backed orchestrator described below slots in behind the same `planTrip` interface when one is chosen.

Rules the algorithm enforces, each of which is easy to regress:
- A day never spans two cities, and never exceeds 8 hours of sightseeing.
- No place appears twice in one trip.
- Cities are ordered by how well they match the stated interests, so "nature" opens in Zhangjiajie and
  "culture" opens in Beijing — then reordered nearest-neighbour from that first city so the route does not
  criss-cross the country between consecutive days.
- **Travel between cities is charged to the day.** `travelEstimate` turns straight-line distance into hours:
  a detour factor for winding roads (1.7 in the mountains, 1.3 on the plains), 28 km/h over Himalayan passes
  against 65 km/h on expressways, and legs over 400km flat are treated as flights (flight time plus three
  hours of airport). A leg over six hours is a `fullDay` and nothing else is scheduled that day.
- **A full-day journey gets a day of its own**, budgeted in the allocation before places are packed. Without
  that, the arriving city spent its single allotted day on the road and its places were never scheduled —
  and *adding days did not help*, which made the shortfall impossible for a traveller to act on. Travel days
  come out of the requested budget: asking for two days gets two, one of which may be entirely on the road.
- **The trip starts and ends where the traveller does.** The origin is **required** on the planner — left
  optional, it was skipped, and the plan silently became a list of places that began mid-trip and ended
  nowhere. With it, the plan opens with the journey in and closes with the journey home, both costed like
  any other leg. A trip saved without one (or from before this existed) says so on the itinerary rather
  than quietly omitting the journey. Without it the itinerary dropped people in Kaza and stopped. The first city is chosen as the
  one nearest the origin, so the trip runs outward and back rather than crossing the region to begin.
- **A long journey spans days, not hours.** `TravelLeg.days` is `ceil(hours / a day's travelling)`, and a
  leg that takes three days emits three. Treating every journey as at most one day let a 25-hour haul sit
  inside a single day.
- **The plan says how many days the trip actually needs.** `daysNeededFor` re-runs the planner with growing
  day counts until every chosen place fits, and stores the answer as `plan.daysNeeded`. "This trip needs 3
  days to see everything you picked" is advice a traveller can act on; "some places did not fit" leaves them
  guessing. It is computed once at save time, and asks the planner itself rather than making a second
  estimate that could disagree with it.
- When the seeded places cannot fill the requested days, the plan reports `unfilledDays` and the UI says so
  rather than silently returning a shorter trip.

**Never blame the traveller for the planner's shortfall.** A place they chose that the plan could not fit
is "not on your itinerary", never "not in your plan" — they did plan it; we ran out of days. The itinerary
names the dropped places and links to a replan at the needed length.

**Why travel is costed at all**: the planner once put McLeod Ganj and Spiti Valley on consecutive days as
places "in Shimla" — 150km from Shimla in opposite directions, and a 10-hour mountain drive apart over
Kunzum Pass, which is closed most of the year. A plan that cannot physically be walked is worse than a
shorter one, so the estimate is deliberately pessimistic: overestimating costs an easy afternoon,
underestimating strands someone at a closed pass.

## Travel mode

The planner asks **how** the traveller is crossing the distance — flight / train / bus / own car /
motorbike — because the same two cities are a different journey by each, and the itinerary must differ
accordingly. Delhi→Leh is a morning by air and three days by motorbike; on a bike the road *is* the trip.

`travelEstimate(from, to, mode)` takes it, and `ROAD_KMH` holds each mode's plain and hill speed plus how
long a day's travelling lasts in it — a rider stops sooner than a driver, so `bike` covers 8 hours a day
against `car`'s 11. Stating the mode changes day packing, `daysNeeded` and therefore the length of the trip.

**The planner shows the cost of each mode before you commit.** `ModePicker` re-costs the ticked places
through `estimateModes` (a server action calling the same planner) whenever the selection, origin or
interests change, and prints the days each way would need beside its label — "Flying 4 days · Bus 7 days ·
Motorbike 9 days". Answering "how long by bus?" is only useful before the trip is built, and the estimates
come from the planner itself so they cannot drift from the itinerary it produces.

Three terrain rules, each the fix for a specific wrong answer:

- **Hill country is elevation, not latitude.** A city at ≥1,000m (`cities.elevation_m`, from Wikidata
  P2044) is in the hills. The old rule — north of 30° — was only ever true of the Himalaya: it made
  Rome→Florence a 13-hour mountain drive and missed Darjeeling, Gangtok and Munnar. Unknown elevation
  counts as plains.
- **Train speed is per country** (`travelProfileFor`): Shinkansen, Chinese HSR and Frecciarossa are not
  Indian Railways.
- **Mountainous means *both* ends in the hills.** Testing either end made Mumbai→Dharamshala a 2,500km
  Himalayan drive — 91 hours across nine days — when it is a flight and a morning in a taxi.
- **A leg with one end high in the mountains runs slowly whichever way it is travelled.** Only slowing the
  climb made Delhi→Kaza 15.4h out and 9.7h home over the same road.
- **Mode is inferred only when unstated**, from distance: over 400km assumed flown. That inference is what
  the question exists to replace — it assumes every city has an airport, and Kaza has none.

### Still open

`travelEstimate` is geometry plus heuristics, not routing. It does not know that there is no railway to Leh,
that Kunzum Pass is shut from October to May, or where airports actually are. A stated mode that the leg
cannot support should say so rather than quietly costing it as something else. The mode is currently
trip-wide; most trips fly in and drive around, so it wants to be per leg with the trip's answer as default.

## Planned: refining the mode per leg

`travelEstimate` still *infers* the mode when none is given — under 400km flat is
assumed to be a road journey, over that a flight, anything mountainous a slow drive. That guess is the
weakest part of the travel model, and it is wrong in both directions: someone flying Delhi→Leh is charged
a two-day drive, and someone riding a motorbike to Spiti is charged an airport they never see.

**Ask at plan time instead**: flight, train, bus, own car, motorbike. This answers the open question left
in `docs/route-animation-research.md` ("seeded per city-pair, a heuristic on distance, or a user choice at
plan time") — it is the user choice, and it is the only one of the three that can be right, because the
same two cities are a different journey depending on how you cross the distance.

**The mode must change the itinerary, not just annotate it.** This is the whole point: the same two cities
are a different trip depending on how you cross the distance, so the plan has to come out different. Delhi
to Leh is a 1.5-hour flight or a two-day drive over two 5,000m passes — one leaves a full day to sightsee
on arrival, the other consumes the day and the next. Because `planTrip` already charges travel against the
day's 8-hour budget and marks a leg over six hours as a `fullDay`, feeding it a real mode changes how many
places fit, how many days the trip needs, and whether it reports `unfilledDays` at all. A trip that says
"4 days" for a flyer and "6 days" for a driver is the correct outcome, not a bug.

What it changes once built:

- **`travelEstimate` takes the mode** rather than guessing it, and each mode carries its own speed and
  fixed overhead — an airport costs ~3 hours whatever the distance, a train station far less, a car none.
  The signature already takes two coordinates; the mode is a third argument, and the current heuristic
  becomes the fallback when nothing is stated.
- **Day packing shifts accordingly.** A mode that turns a 4-hour leg into a 10-hour one pushes places out
  of that day and into the next, which is exactly the behaviour that stopped the planner promising McLeod
  Ganj and Spiti Valley on consecutive days. The machinery is already there; it is being fed a guess.
- **Nearest-neighbour ordering should follow the mode too.** Cities are currently ordered by road-ish
  distance, but a flyer's cheapest next hop is the one with an airport, not the one closest on the map.
- **The mode belongs on the trip, and per leg.** Most trips fly in and drive around, so a single trip-wide
  answer is wrong — the schema needs a mode per city-pair, defaulting to the trip's stated preference.
- **It unblocks the vehicle on the route line** (`docs/route-animation-research.md`): the research
  recommends a vehicle riding the route via CSS Motion Path, with the mode driving both the icon and the
  line style — rail as a dashed track, flight as a lifted arc. Today there is nothing that says which.
- **Some modes make a route impossible, not merely slow.** There is no train to Kaza and no airport in
  Spiti; a motorbike over Kunzum Pass is seasonal in a way a flight is not. A mode the leg cannot support
  should say so rather than quietly costing it as a drive.

Open question: whether to ask once ("how are you travelling?") or per leg. Per leg is more accurate and
more tedious; the likely answer is one trip-wide default with per-leg override, asked only where the
choice actually changes the plan.

**A place far from its city should be its own city.** Distant places seeded under a convenient nearby city
make the itinerary lie, because the planner only costs travel *between cities*. Check with:

```sql
SELECT round((ST_Distance(p.location::geography, c.location::geography)/1000)::numeric,0) AS km,
       p.name, c.name FROM places p JOIN cities c ON c.id=p.city_id
WHERE ST_Distance(p.location::geography, c.location::geography) > 40000 ORDER BY km DESC;
```

Roughly 60km is the limit of a genuine day trip (Mutianyu from Beijing is fine); beyond that, seed a city.

Generated plans are denormalised into `trips.plan` as JSON, so a saved itinerary stays stable even if the
underlying places change.

## Product concept

An AI-powered travel app that takes a user through discover → plan → experience → remember for a trip,
centered on a 3D interactive world map. The end-to-end user journey:

1. **Discover** — user picks a country on a 3D world map (e.g. China) and explores it: cities, famous and
   hidden places, nature, culture, food.
2. **Tell the app about yourself** — free-form preferences ("vegetarian, 10 days, mountains/culture/peaceful
   places, ₹1 lakh budget").
3. **AI plans the trip** — suggests a route (e.g. Beijing → Xi'an → Zhangjiajie) with lodging, food, sights,
   inter-city travel, and what's worth visiting that month.
4. **Discover special things** — surfaces things a user might miss: a museum's special stamp, a national
   park's visitor passport, a city's collectible souvenir, an official travel book.
5. **Save the journey** — during the trip, the user adds their own photos, videos, tickets, notes, stamps,
   souvenirs, and visited places.
6. **Make a travel passport** — after the trip, everything is composed into a personalized Journey
   Book/Passport (per-city sections with photos, tickets, stamps, collectibles), kept digitally or ordered
   as a printed book.

Each step maps to a domain module below: discover/explore → Destination module; preferences + AI planning →
AI module + Recommendation module; special/collectible discovery → Souvenir + Passport modules; saving trip
content → Media module; the final journey book → Passport module's composition + PDF/print generation.

## Intended architecture

Build as a **modular monolith first** (Level 1). Only split into independently deployable services (Level 2)
when a specific module's scale or team-ownership needs actually require it. Do not build microservices
up front.

### Level 1 — Modular monolith (build this first)

- **Frontend**: Next.js + React + TypeScript, Tailwind CSS, shadcn/ui, PWA with offline support. Includes the
  3D world map (country selection + explore view) as a first-class UI surface, not an afterthought bolted
  onto a conventional list/search UI.
- **API layer**: Next.js API routes / tRPC, handling auth/authz, rate limiting, validation, logging — as
  cross-cutting concerns in front of the domain modules, not duplicated per module.
- **Domain modules** (separate modules within the single backend, not separate services):
  - User/Auth — profiles, preferences, roles & permissions
  - Destination — countries, cities, regions, attractions/POIs; powers the discover/explore step
  - Trip/Itinerary — trip planning, itinerary, bookings; holds the AI-generated route and day-by-day plan
  - Places — hotels, restaurants (with dietary filters), experiences
  - Recommendation — personalized suggestions, season/weather, budget planning; turns free-form user
    preferences into constraints the AI module plans against
  - AI — trip planner agent, recommendation agent, travel memory agent (see AI architecture below)
  - Souvenir — collectibles, custom designs, print services; surfaces "special things" (museum stamps,
    park passports, city collectibles, official travel books) tied to specific places
  - Passport — digital passport, stamps/souvenirs, PDF generation; composes saved trip content (photos,
    tickets, notes, stamps, souvenirs, visited places) into the per-city Journey Book and drives print orders
  - Media — photos/videos, image processing, storage integration; backs the in-trip "save your journey" step
- **Data**: PostgreSQL + PostGIS (geospatial + relational data, vector search via pgvector), Redis (cache,
  sessions, rate limiting), S3/R2 (user photos, passport assets, generated files).
- **Background jobs**: Trigger.dev / BullMQ for passport generation, image processing, notifications — anything
  slow or non-interactive should go through a queue + worker rather than blocking a request (see Async
  architecture below).
- **Observability**: Sentry + OpenTelemetry for error tracking, performance, distributed tracing.
- **Deployment**: Vercel (serverless/containers, autoscaling, CI/CD via GitHub Actions).

### Level 2 — Evolution path (only when scale requires it)

Modules become independently deployable services behind an API Gateway (auth, rate limiting, routing,
request/response transformation), each with its own repository and datastore access. Infra moves toward
AWS/Kubernetes (EC2/Fargate autoscaling, ElastiCache, S3, CloudWatch, Secrets Manager) sitting behind
Cloudflare CDN/WAF and a load balancer.

Evolution phases: (1) modular monolith → (2) split out core services likely to need independent
scaling first (AI, Passport, Media) → (3) full microservices / service mesh only at high scale.

## AI architecture

**Do not build one giant "AI service."** Structure AI work as an orchestrator delegating to specialized
agents, each with a narrow, explicit tool surface:

- **AI Orchestrator** routes to specialized agents:
  - *Trip Planner Agent* — turns stated preferences (diet, duration, interests, budget) into a concrete
    multi-city route with lodging, food, sights, inter-city transport, and month-appropriate timing.
  - *Recommendation Agent* — personalized place/food/experience suggestions, including the "special things"
    a user would otherwise miss (stamps, visitor passports, collectibles, official books).
  - *Travel Memory Agent* — works over the user's saved trip content (photos, tickets, notes, stamps) to
    compose and caption the Journey Book/Passport.
- **Tool layer**: agents call explicit tools only — `searchPlaces()`, `searchRestaurants()`, `getWeather()`,
  `calculateRoute()`, `searchHotels()`, `getSouvenirPrograms()`, `searchOfficialSources()`,
  `calculateBudget()`. These tools wrap external APIs / the DB.
- **Governing principle**: the LLM decides *what it needs*; the application decides *what it is allowed to
  do*. Never let a model call external APIs or the DB directly — route everything through the tool layer so
  permissions and validation are enforced by application code, not by the model.
- **AI content flow**: external content → sanitize → retrieve → LLM → validate structured output → application.
  Treat any content pulled in for the LLM (search results, page content, etc.) as untrusted and sanitize
  before it reaches the model; validate the model's structured output before using it in application logic.

## Geospatial

Flow: user location / map interaction (Mapbox) → coordinates → PostGIS query → parallel lookups across
attractions/restaurants/hotels → recommendation engine. Geospatial queries should go through PostGIS rather
than ad hoc distance math in application code.

## Async / background jobs

Long-running or non-interactive work should follow the job pattern, not run inline in a request:
request → create job → enqueue → background worker processes it (e.g. process photos, generate layout,
generate PDF, upload to S3) → update job status in DB → notify user.

Apply this pattern to: passport generation, AI itinerary generation, photo analysis, PDF generation, email
sending, print-order processing.

## Security

- Standard request path: HTTPS → Cloudflare WAF → authentication → authorization → input validation →
  business logic → data stores.
- Secrets live in a secrets manager, never in code/env files committed to the repo.
- S3 access is via private buckets + presigned URLs, not public buckets.
- Database is on a private network, not directly internet-accessible.
- Logs must never contain passwords, tokens, or other sensitive user data.
- GDPR compliance is a requirement, not an afterthought — keep encrypted data at rest and in transit, and
  respect data access/deletion requirements when designing user data models.

## CI/CD

GitHub Actions pipeline: tests → security scans → build → deploy. Target deploy is Vercel for the Next.js
app, with managed PostgreSQL and Redis, and blue/green-style deploys with rollback support.
