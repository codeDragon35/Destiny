# Memory books and print

A second way into the app, and the first thing in it anyone would pay for. Collected 2026-09-20.
Nothing here is built; this is a decision record, not a plan of record.

Which library builds the layout surface itself is decided separately, in
`docs/layout-canvas-research.md`.

## The short version

Today the passport is the **end of a planned trip**: you plan an itinerary, tick what you saw, and the book
composes itself. That shuts out everyone who already travelled, and everyone who does not want to plan
through us at all.

The idea: let a signed-up traveller **upload photos, say where they were, and get the same digital
passport** — no itinerary required. Then let them order it as a physical object, alongside posters, diaries
and cards made from their own pictures.

Two things follow from that, and they are worth stating plainly because they change what the app is:

- **Uploads become an entry point, not an epilogue.** The trip planner stops being the only front door.
- **It is the first revenue surface.** Everything else in the app is free to run — Wikimedia photos, no
  API keys, no per-request cost. Print is not, and it is the part with real money and real obligations on
  both sides.

## Journey without an itinerary

A traveller uploads photos and names the places. From that we compose the same Journey Book the planned
route produces: chapters per city, a route map, stamps, page styles per region.

What already exists and carries over:

- `PassportBook.tsx` renders the booklet and takes leaves; it does not care where they came from.
- Uploads work (`src/modules/media/storage.ts`, `/api/uploads/[name]`), with UUID filenames and validation
  on write and read.
- `pageStyleFor` gives each region its character, and `RouteMap` draws the route from city coordinates.

What does not:

- **The passport is built from a trip.** Chapters, progress and ownership all key off `trips` and
  `trip_progress`. A book with no itinerary needs those to be optional, not assumed.
- **Place resolution is the hard part.** A traveller typing "Spiti" must reach the seeded Spiti Valley, or
  become a new candidate place. This is the same machinery as "Planned: travellers as a source of data" in
  `CLAUDE.md`, and should be built once and shared, with the same rule: a typed name is a search string,
  never a fact, and QID verification happens before anything is seeded.
- **Ordering.** A planned trip has days; an uploaded one has whatever order the photos imply. EXIF
  timestamps are the obvious source, and are missing or wrong often enough that the traveller must be able
  to reorder by hand.

## Match what we know, ask about what we do not

The part that makes this more than a photo printer. A traveller who never planned anything uploads what
they captured; the system **recognises what it already holds, and asks about what it does not** — and the
answers populate the itinerary data for whoever plans that place next.

### Matching

A photo tagged "Mawlynnong" should attach to the seeded Mawlynnong, and a souvenir the traveller names
should attach to the `collectibles` row we already hold for it — the village stamp, the park passport, the
museum's book. When we recognise it, the book composes itself: the collectible gets its proper name, its
`where_to_get`, its kind and its icon, with nothing for the traveller to type.

The matching itself is the same shared problem as candidate places: a typed name is a search string, never
a fact. Coordinates beat names where a photo carries them, since people spell places many ways and
`wbsearchentities` cheerfully returns a genus of insects for "Agra".

### Asking

What we cannot match is the valuable part. "You photographed something at Kibber we do not have — what is
it? Where did you get it? Could someone else find it?" Those three answers are exactly the shape of a
`collectibles` row (`name`, `where_to_get`, `kind`), and the traveller is the one person qualified to give
them, because they were standing there.

The incentive is what makes this work, and it is worth being explicit about: **they are not filling in a
form to help us.** They are captioning their own keepsake before it gets printed, at the one moment they
care most about getting the details right. The dataset improves as a by-product.

### The rule that must not bend

**A submission is a candidate, never a fact.** `CLAUDE.md` already insists seeded collectibles be real and
verifiable, because sending someone hunting for a stamp table that does not exist wastes their day. A
user-reported souvenir has had no such check, and print orders give a reason to report things loosely —
somebody will name a shop, or something they bought once from a stall that has since gone.

So: it lands in the same candidate table as reported places, shown as "a traveller reported…" and kept out
of planned itineraries until reviewed. Corroboration by coordinates, not by name string. Promotion to
`collectibles` is a human step. Their *own* book can show what they said immediately — it is their memory,
and no one else is misled by it.

### Why this is the strongest argument for one app

The two halves feed each other. Every uploaded journey tells the planner which places people actually go
to, in what order, in what season, and what they found there that we never listed. A planner alone gets its
data from seeding; a planner with this gets it from travellers. That loop only exists if both live in one
application.

## The print shop

Order the book as a physical object, and other things made from the same photos: posters, diaries, cards.

### What has to be decided first

- **Print partner, and therefore the whole shape of it.** A print-on-demand API (Prodigi, Gelato, Printful)
  means no inventory and no shipping logistics, at a worse margin; doing it directly means the opposite.
  This decision sets the product catalogue, the sizes, the paper, and what an order even looks like — it
  cannot be deferred past the first line of code.
- **Payments.** Nothing in the app takes money today. That brings PCI scope (avoided almost entirely by
  using a hosted checkout such as Stripe Checkout — never handle card details directly), refunds, failed
  payments, and an order that can be half-paid.
- **Fulfilment is asynchronous and can fail after the money is taken.** This is exactly the job pattern
  already described in `CLAUDE.md`: request → create job → enqueue → worker renders the PDF → upload to
  S3/R2 → submit to the printer → track status → notify. An order needs a status a person can look at, and
  a failure needs a path that is not "the money vanished".

### What it demands of the rest of the app

- **Print-resolution assets.** Screen uploads are not print. A photo that looks fine at 400px wide is
  unusable at 300dpi on A3, and the traveller must be told *at upload*, not at checkout, because by then
  the photo may be the only copy they have of something they cannot reshoot.
- **A real PDF pipeline.** Today "Print as a book" uses the browser's own dialog, which is deliberate and
  correct for a keepsake you print at home. A commercial printer needs a generated PDF with bleed, trim
  marks, CMYK and embedded fonts. That is a different job, not a tweak to the print stylesheet — keep both.
- **Addresses and tax.** A physical order means storing a shipping address, which is personal data under
  the GDPR obligations `CLAUDE.md` already commits to, and sales tax that varies by destination.

### Obligations that come with taking money

- **Photo rights.** Printing a photo is a different act from displaying it. Terms must cover what we may do
  with an uploaded image, and printing someone else's photograph is the traveller's representation to make,
  not ours to assume.
- **Content review before print.** An automated pipeline that takes any uploaded image and prints it will
  eventually print something illegal. Deciding *when* a human looks is a real decision, not a detail.
- **Consumer rights.** A personalised item is usually exempt from standard distance-selling return rights,
  but a misprint is not. The difference needs to be written down before the first order.

## Suggested sequence

1. **Passport without an itinerary** — the whole idea is worthless if the book cannot exist without a plan,
   and this part is free to build against what already works.
2. **Place and collectible resolution, shared with the candidate-places idea** — build it once. This is the
   matching half, and it is what makes an uploaded journey compose itself rather than be typed out.
3. **The questions, and the candidate table behind them** — the contribution loop. Worth building before
   print, because it is the part that improves the product for everyone, and it needs no payment provider.
4. **PDF generation, as a queued job** — useful on its own, since "download my passport" is already asked
   for and the browser dialog does not produce a shareable file.
5. **Print and payments last** — the only part with money, obligations and an outside dependency, and the
   only part that cannot be undone quietly if it turns out nobody wants it.

## Open questions

- How much do we ask? Every unmatched thing is a question, and a traveller with forty photos will abandon
  forty questions. Likely answer: ask about what they are actually printing, and let the rest go untagged.
- Does an uploaded journey compete in the photo competition (`CLAUDE.md`, "Planned: travellers as a source
  of data")? They are the same photos, and the answer decides whether consent is asked once or twice.
- Is the print catalogue ours or the partner's? Offering every product a print API exposes is the fastest
  path and the worst one — a travel diary and a coffee mug do not belong in the same shop.
- What happens to an order when the traveller deletes their account mid-fulfilment?
