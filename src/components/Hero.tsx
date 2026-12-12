import type { Photo } from "@/modules/media/wikimedia";

/** Stable hue per name so gradient fallbacks differ between places but never shift between renders. */
function hueFrom(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 360;
  return h;
}

export default function Hero({
  title,
  kicker,
  summary,
  photo,
  seed,
  height = "h-[46vh]",
}: {
  title: string;
  kicker?: React.ReactNode;
  summary?: string | null;
  photo: Photo | null;
  seed: string;
  height?: string;
}) {
  const hue = hueFrom(seed);

  return (
    <header className={`relative ${height} min-h-[300px] max-h-[520px] w-full overflow-hidden`}>
      {photo ? (
        <img
          src={photo.url}
          alt=""
          className="absolute inset-0 h-full w-full scale-105 object-cover motion-safe:animate-[kenburns_24s_ease-out_forwards]"
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(120% 90% at 20% 10%, hsl(${hue} 55% 28%), transparent 60%),
                         radial-gradient(100% 80% at 85% 30%, hsl(${(hue + 45) % 360} 50% 24%), transparent 55%),
                         #123F7A`,
          }}
        />
      )}

      {/* Keeps text legible over any photo without tinting it: dark only where
          the title sits, the rest of the picture at full colour. */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/10" />

      <div className="relative mx-auto flex h-full max-w-6xl flex-col justify-end px-6 pb-12 sm:px-10 sm:pb-16">
        {/* Pages pass their own back link and counts; on a photo they must be
            white whatever colour the page gave them. */}
        <div className="hero-kicker">{kicker}</div>
        <h1 className="mt-4 max-w-4xl font-display text-[clamp(2.5rem,7vw,5.5rem)] font-black leading-[0.98] tracking-[-0.03em] text-white">
          {title}
        </h1>
        {summary && (
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/90">{summary}</p>
        )}
      </div>

      {photo?.credit && (
        <p className="absolute bottom-3 right-4 text-xs text-white/70">
          Photo: {photo.credit}
        </p>
      )}
    </header>
  );
}
