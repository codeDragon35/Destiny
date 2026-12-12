import Plane from "./Plane";

/**
 * Full-page loading state: a plane flying an arc between two stations on the
 * route line, the same picture the rest of the app is built on.
 */
export default function PlaneLoader({ label = "Loading…" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[60vh] w-full flex-col items-center justify-center px-6 text-center"
    >
      <div className="relative h-24 w-[320px] max-w-full">
        <svg viewBox="0 0 320 96" className="absolute inset-0 h-full w-full" aria-hidden>
          <path d="M20 78 Q160 -10 300 78" fill="none" stroke="#123F7A" strokeOpacity="0.25" strokeWidth="3" strokeDasharray="6 8" />
          <line x1="20" y1="84" x2="300" y2="84" stroke="#123F7A" strokeWidth="5" strokeLinecap="round" />
          <circle cx="20" cy="84" r="9" fill="#C24E0C" stroke="#123F7A" strokeWidth="3" />
          <circle cx="300" cy="84" r="9" fill="#FFFFFF" stroke="#123F7A" strokeWidth="3" />
        </svg>
        <div className="plane-arc absolute left-0 top-0 text-clay">
          <Plane size={26} />
        </div>
      </div>
      <p className="mt-6 text-lg font-bold text-forest">{label}</p>
    </div>
  );
}
