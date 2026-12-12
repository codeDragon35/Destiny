/** A small plane, side on, nose to the right. Inherits colour via currentColor. */
export default function Plane({ className = "", size = 18 }: { className?: string; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden
      className={className}
      fill="currentColor"
    >
      <path d="M21.5 11.2 14 9.6 9.4 2.8a.9.9 0 0 0-.8-.4H7.3l2.5 7.2-4.6-1-1.7-2.3a.6.6 0 0 0-.5-.2H2l1.2 4.3c.1.4.4.7.8.8l17.2 3c.9.1 1.6-.5 1.6-1.4 0-.7-.5-1.4-1.3-1.6Z" />
      <path d="m9.8 14.4-2.5 6.9h1.3c.3 0 .6-.2.8-.4l4-6Z" />
    </svg>
  );
}
