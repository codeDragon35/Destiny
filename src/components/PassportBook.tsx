"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * The passport as a booklet you turn, not a page you scroll. Two leaves sit
 * side by side as in an open passport; the arrows turn a spread at a time.
 *
 * Only the screen is paged. Printing unhides every leaf and lets the print
 * stylesheet break them, so "Save as PDF" still yields the whole book.
 */
export type Leaf = {
  /** Stable key, also used in the URL hash so a spread is linkable. */
  id: string;
  /** Printed in the page furniture: "Meghalaya", "Stamps", "Memories". */
  label: string;
  content: ReactNode;
};

export default function PassportBook({
  cover,
  leaves,
}: {
  cover: ReactNode;
  leaves: Leaf[];
}) {
  // Spread 0 is the cover alone, as a closed passport shows only its front.
  const spreads: Leaf[][] = [];
  for (let i = 0; i < leaves.length; i += 2) spreads.push(leaves.slice(i, i + 2));

  const total = spreads.length + 1;
  const [spread, setSpread] = useState(0);
  // Which way the last turn went, so the incoming leaves animate from that edge.
  const [dir, setDir] = useState<1 | -1>(1);

  function go(next: number) {
    const clamped = Math.min(total - 1, Math.max(0, next));
    if (clamped === spread) return;
    setDir(clamped > spread ? 1 : -1);
    setSpread(clamped);
  }

  // Arrow keys turn pages, as they would in any reader.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = document.activeElement;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowRight") go(spread + 1);
      if (e.key === "ArrowLeft") go(spread - 1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onCover = spread === 0;
  const current = onCover ? [] : spreads[spread - 1];

  return (
    <div className="passport-book">
      {/* Screen: one spread at a time. */}
      <div className="print:hidden">
        <div className="passport-binding relative mx-auto grid gap-0 sm:grid-cols-2">
          {onCover ? (
            <div className="sm:col-span-2">{cover}</div>
          ) : (
            current.map((leaf, i) => (
              <article
                key={leaf.id}
                className={`passport-leaf ${dir === 1 ? "leaf-in-right" : "leaf-in-left"} ${
                  i === 0 ? "leaf-left" : "leaf-right"
                }`}
                style={{ animationDelay: `${i * 70}ms` }}
              >
                <div className="passport-leaf-body">{leaf.content}</div>
                <footer className="passport-folio">
                  <span>{leaf.label}</span>
                  <span>{String(leaves.indexOf(leaf) + 1).padStart(2, "0")}</span>
                </footer>
              </article>
            ))
          )}
          {/* An odd final leaf leaves the facing page blank, as a real book does. */}
          {!onCover && current.length === 1 && (
            <div className="passport-leaf leaf-right passport-leaf-blank" aria-hidden />
          )}
        </div>

        <nav className="mt-6 flex items-center justify-center gap-5" aria-label="Passport pages">
          <button
            type="button"
            onClick={() => go(spread - 1)}
            disabled={spread === 0}
            aria-label="Previous page"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-forest/25 bg-cream text-forest shadow-sm transition hover:bg-surface disabled:cursor-not-allowed disabled:opacity-30"
          >
            <span aria-hidden>←</span>
          </button>

          <div className="flex items-center gap-2">
            {Array.from({ length: total }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => go(i)}
                aria-label={i === 0 ? "Cover" : `Spread ${i}`}
                aria-current={i === spread}
                className={`h-2 rounded-full transition-all ${
                  i === spread ? "w-6 bg-clay" : "w-2 bg-forest/25 hover:bg-forest/45"
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => go(spread + 1)}
            disabled={spread === total - 1}
            aria-label="Next page"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-forest/25 bg-cream text-forest shadow-sm transition hover:bg-surface disabled:cursor-not-allowed disabled:opacity-30"
          >
            <span aria-hidden>→</span>
          </button>
        </nav>

        <p className="mt-3 text-center text-[11px] text-neutral-500">
          {onCover
            ? `Cover · ${leaves.length} ${leaves.length === 1 ? "page" : "pages"} inside`
            : `Pages ${current.map((l) => leaves.indexOf(l) + 1).join("–")} of ${leaves.length}`}{" "}
          · use ← and → to turn
        </p>
      </div>

      {/* Print: the whole book, every leaf, broken by the print stylesheet. */}
      <div className="hidden print:block">
        <div className="passport-page">{cover}</div>
        {leaves.map((leaf) => (
          <section key={leaf.id} className="passport-chapter passport-page">
            {leaf.content}
          </section>
        ))}
      </div>
    </div>
  );
}
