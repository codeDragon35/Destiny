# Layout canvas research

Which library gives a traveller a canvas to arrange their own photos into a page — the scrapbook surface
behind memories and the printed book. Collected 2026-09-20. **Nothing here is built.** This is a decision
record, not a plan of record. It answers the *how* behind `docs/memory-books-and-print.md`, which decides
the *what*.

## The short version

**`react-moveable` (MIT).** It manipulates real DOM elements rather than canvas pixels, which is the
whole argument: the passport has to print, and a canvas bitmap does not.

**Do not use tldraw.** Its licence changed in September 2025 and it is no longer usable in a product
without paying.

## The licence trap

**tldraw** is the infinite-canvas SDK every search recommends, and it is disqualified. From SDK 4.0
(September 2025) production use requires a licence key: a 100-day trial, a free *hobby* licence that is
non-commercial and forces a "made with tldraw" watermark onto the canvas, or a commercial licence
negotiated through sales — reported at roughly $6k/year, with no public price list.

It is not open source in any sense useful here. The same caution applies to Excalidraw's SDK. Check the
licence before the feature list: these two are the most-recommended and the least usable.

## The options

| Library | Gives | Licence | Verdict |
| --- | --- | --- | --- |
| **react-moveable** | Drag, resize, rotate, **snap**, group, on plain DOM elements | MIT, 10.8k★ | **Recommended** |
| **react-konva** | Full canvas scene graph; React 19; Next.js fine on Konva 10+ | MIT, 6.4k★ | Overkill, and breaks print |
| **fabric.js** | Canvas image editing, tree-shakeable v6, TS types | MIT | No official framework bindings |
| **craft.js** | Drag-and-drop *page editor* framework | MIT | Wrong shape — for building editors |
| **react-rnd** | Drag + resize only | MIT | No rotation; a scrapbook needs tilt |
| **tldraw** | Infinite canvas, whiteboard | **Proprietary, watermark or ~$6k/yr** | Disqualified |

## Why DOM beats canvas here

This is the deciding argument and it is specific to this app, not a general preference.

`react-moveable` transforms **real DOM elements**. Each photo stays an `<img>` in ordinary markup, so
everything the theme already does keeps working:

- the `.washed` photo treatment,
- cream card styling and the ink-tinted shadows,
- `Reveal` and the motion rules,
- and critically the `@media print` rules in `globals.css`.

A Konva or Fabric canvas is an **opaque bitmap to CSS**. Print, `.washed`, and the paper theme would all
have to be re-implemented inside the canvas, and print fidelity is the entire point of the passport —
`PassportActions` relies on the browser's own print dialog rather than shipping a PDF library. That makes
canvas disqualifying rather than merely heavier.

`react-moveable`'s **snapping** matters too: free placement without alignment guides produces layouts that
look accidental rather than composed.

## Worth reading, not depending on

- **`passepartout`** (Apache 2.0) — a local-first photo album layout tool that *never crops your photos*,
  with a deliberate decorative tilt for a scrapbook look. It is a **standalone Vue app with 0 stars**, not
  an embeddable library, so it is a design reference rather than a dependency. Its principle — never crop,
  treat whitespace as design — sits well with the editorial register the rest of the app keeps.
- **`immich-book`** — turns photo collections into print-quality books and PDFs. Relevant to the print
  half of `memory-books-and-print.md`.

## What this needs from the app

The data layer largely exists. `src/modules/passport/memories.ts` already stores `kind` (`photo` | `note`),
`imagePath`, `placeId`, `dayNumber` and `tags`, and the passport renders a "Your memories" section.

A layout canvas adds one thing: **per-memory position, size and rotation**, which nothing stores today.

**Check this first.** The `memories` table is queried with raw SQL in that module but is **not defined in
`src/db/schema.ts`** — the tables there are countries, regions, cities, places, activities, trips,
collectibles and tripProgress. So it exists in a migration without a Drizzle definition, and `db:generate`
does not know about it. Confirm whether that is deliberate before adding columns, or the generated
migration will not match the database.

## The tension to resolve before building

**A user-arranged layout is fixed pixels; the passport is responsive and printable.** Those pull against
each other. Free-form placement that looks right on a laptop reflows badly on a phone and can break across
a printed page — and `@media print` already has to stop a chapter splitting across sheets.

The safer shape is **constrained placement**: slots with adjustable tilt and scale, as passepartout does,
rather than a true free canvas. It survives both reflow and print, and it is much harder for a traveller to
make something ugly. A full free canvas is the more impressive demo and the worse keepsake.

## Sources

- [react-moveable / daybrush/moveable](https://github.com/daybrush/moveable) — MIT, 10.8k★, drag/resize/rotate/snap/group
- [react-konva](https://github.com/konvajs/react-konva) — MIT, 6.4k★, React 19, Next.js on Konva 10+
- [tldraw SDK licence](https://tldraw.dev/community/license) — licence key required from SDK 4.0
- [tldraw licence key docs](https://tldraw.dev/sdk-features/license-key) — hobby tier watermark
- [passepartout](https://github.com/mchacher/passepartout) — Apache 2.0, never-crop album layout
- [immich-book](https://github.com/ch1bo/immich-book) — photo books from albums
- [craft.js](https://github.com/prevwong/craft.js/) — MIT, page-editor framework
- [react-rnd](https://github.com/bokuweb/react-rnd) — MIT, drag + resize
- [Konva vs Fabric vs PixiJS, 2026](https://www.pkgpulse.com/guides/fabricjs-vs-konva-vs-pixijs-canvas-2d-graphics-2026)
