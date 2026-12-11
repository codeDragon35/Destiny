/**
 * The one ownership rule, kept free of Auth.js and the database so it can be
 * tested directly. A trip with no owner (planned signed out) stays editable by
 * anyone with the link; an owned trip only by its owner and the co-travellers
 * who joined through its invite. A signed-out viewer never matches an owner —
 * `null === null` must not grant access to owned trips.
 */
export function canEditTrip(
  ownerId: string | null,
  viewerId: string | null,
  isMember = false,
): boolean {
  if (ownerId === null) return true;
  if (viewerId === null) return false;
  return ownerId === viewerId || isMember;
}
