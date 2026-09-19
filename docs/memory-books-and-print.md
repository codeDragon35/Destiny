# Memory books and print

A second way into the app, and the first thing in it anyone would pay for. Collected 2026-09-20.
Nothing here is built; this is a decision record, not a plan of record.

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
2. **Place resolution shared with the candidate-places idea** — build it once.
3. **PDF generation, as a queued job** — useful on its own, since "download my passport" is already asked
   for and the browser dialog does not produce a shareable file.
4. **Print and payments last** — the only part with money, obligations and an outside dependency, and the
   only part that cannot be undone quietly if it turns out nobody wants it.

## Open questions

- Does an uploaded journey compete in the photo competition (`CLAUDE.md`, "Planned: travellers as a source
  of data")? They are the same photos, and the answer decides whether consent is asked once or twice.
- Is the print catalogue ours or the partner's? Offering every product a print API exposes is the fastest
  path and the worst one — a travel diary and a coffee mug do not belong in the same shop.
- What happens to an order when the traveller deletes their account mid-fulfilment?
