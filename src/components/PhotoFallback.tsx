/**
 * Stands in for a place with no verified photo — which is the right outcome
 * when there is no Wikidata image, never a guessed one. Route blue with a
 * station on a line, so it reads as deliberate rather than broken.
 */
export default function PhotoFallback({ label }: { label?: string }) {
  return (
    <div className="relative flex h-full w-full items-end overflow-hidden bg-forest p-4">
      <span aria-hidden className="absolute inset-x-0 top-1/2 h-[5px] -translate-y-1/2 bg-white/25" />
      <span
        aria-hidden
        className="absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white/60 bg-clay"
      />
      {label && <span className="relative text-xs font-semibold text-white/70">{label}</span>}
    </div>
  );
}
