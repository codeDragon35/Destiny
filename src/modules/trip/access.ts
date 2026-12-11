import { auth } from "@/auth";
import { getTripBySlug, type SavedTrip } from "./queries";
import { canEditTrip } from "./access-rule";
import { isTripMember } from "./members";

export type TripAccess = {
  trip: SavedTrip;
  userId: string | null;
  /** True when the viewer may change progress, add memories or log spending. */
  canEdit: boolean;
  /** True only for the trip's owner: managing who else may edit is theirs alone. */
  isOwner: boolean;
};

/**
 * A trip with no owner stays editable by anyone holding the link, which keeps
 * trips planned before signing in usable. An owned trip is editable by its
 * owner and by co-travellers who joined through the invite link.
 */
export async function tripAccess(slug: string): Promise<TripAccess | null> {
  const trip = await getTripBySlug(slug);
  if (!trip) return null;

  const session = await auth();
  const userId = session?.user?.id ?? null;
  const isOwner = trip.userId !== null && trip.userId === userId;
  const member =
    !isOwner && trip.userId !== null && userId !== null ? await isTripMember(trip.id, userId) : false;

  return { trip, userId, canEdit: canEditTrip(trip.userId, userId, member), isOwner };
}
