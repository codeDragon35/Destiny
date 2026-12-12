/**
 * Layout wrapper kept for the lists that use it. It used to hide anything that
 * started below the fold and fade it in on scroll — and when the observer never
 * fired (short pages, some window sizes) the content stayed invisible: a city
 * page showing two of its three places. Content is now always visible; the
 * route line and photography carry the page instead of per-card motion.
 */
export default function Reveal({
  children,
  className = "",
}: {
  children: React.ReactNode;
  /** Ignored; kept so existing callers need no change. */
  delay?: number;
  className?: string;
}) {
  return <div className={className}>{children}</div>;
}
