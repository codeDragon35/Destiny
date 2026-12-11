/** A traveller's photo, or their initials when they have not added one. */
export default function Avatar({
  image,
  email,
  size,
  className = "",
}: {
  image?: string | null;
  email?: string | null;
  size: number;
  className?: string;
}) {
  const initials = (email ?? "").slice(0, 2).toUpperCase() || "··";
  // Only our own upload route: never render an arbitrary URL from the users row.
  const src = image && image.startsWith("/api/uploads/") ? image : null;
  return src ? (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      className={`rounded-full object-cover ${className}`}
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      className={`grid place-items-center rounded-full ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {initials}
    </span>
  );
}
