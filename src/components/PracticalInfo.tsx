import type { PracticalInfo as Info } from "@/lib/practical";

/** "Before you go" — the facts a traveller needs on arrival, with the visa source linked. */
export default function PracticalInfo({
  info,
  countryName,
  accentText,
  accentRule,
}: {
  info: Info;
  countryName: string;
  accentText: string;
  accentRule: string;
}) {
  return (
    <div className="mt-16">
      <h3 className={`flex items-center gap-4 text-xs uppercase tracking-[0.35em] ${accentText}`}>
        Before you go
        <span className={`h-px w-16 ${accentRule}`} />
      </h3>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-md border border-ink/[0.08] bg-cream p-5 shadow-sm sm:col-span-2">
          <p className="text-[11px] uppercase tracking-[0.16em] text-neutral-600">Money</p>
          <p className="mt-2 text-sm text-forest">{info.currency}</p>
        </div>

        <div className="rounded-md border border-clay/25 bg-accent-100 p-5 shadow-sm">
          <p className="text-[11px] uppercase tracking-[0.16em] text-neutral-600">Emergency</p>
          <ul className="mt-2 space-y-1">
            {info.emergency.map((e) => (
              <li key={e.number} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-neutral-700">{e.label}</span>
                <a href={`tel:${e.number}`} className="font-display text-xl text-forest">
                  {e.number}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-md border border-ink/[0.08] bg-cream p-5 shadow-sm">
          <p className="text-[11px] uppercase tracking-[0.16em] text-neutral-600">Power & roads</p>
          <p className="mt-2 text-sm text-forest">{info.plugs}</p>
          <p className="mt-1 text-sm text-neutral-700">Traffic drives on the {info.drives}.</p>
        </div>

        <div className="rounded-md border border-ink/[0.08] bg-cream p-5 shadow-sm sm:col-span-2">
          <p className="text-[11px] uppercase tracking-[0.16em] text-neutral-600">Visas</p>
          <p className="mt-2 text-sm text-neutral-700">
            Rules depend on your nationality and change often, so check the official source for{" "}
            {countryName}:
          </p>
          <a
            href={info.visa.url}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-block text-sm text-clay hover:underline"
          >
            {info.visa.label} ↗
          </a>
        </div>

        <div className="rounded-md border border-ink/[0.08] bg-cream p-5 shadow-sm sm:col-span-2">
          <p className="text-[11px] uppercase tracking-[0.16em] text-neutral-600">Good to know</p>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-neutral-700">
            {info.tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
