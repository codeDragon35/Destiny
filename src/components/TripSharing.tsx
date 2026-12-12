import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import Avatar from "@/components/Avatar";
import SubmitButton from "@/components/SubmitButton";
import { tripAccess } from "@/modules/trip/access";
import {
  disableInvites,
  getInviteToken,
  listTripMembers,
  removeTripMember,
  rotateInviteToken,
} from "@/modules/trip/members";

/** Owner-only: invite co-travellers by link, see who joined, remove them. */
export default async function TripSharing({ slug, tripId }: { slug: string; tripId: string }) {
  const [token, members] = await Promise.all([getInviteToken(tripId), listTripMembers(tripId)]);
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const link = token ? `${proto}://${host}/trip/${slug}/join?t=${token}` : null;

  // Every action re-checks ownership: rendering this panel is not a permission.
  async function ownerOnly() {
    "use server";
    const access = await tripAccess(slug);
    return access?.isOwner ? access.trip.id : null;
  }

  async function newLink() {
    "use server";
    const id = await ownerOnly();
    if (id) await rotateInviteToken(id);
    revalidatePath(`/trip/${slug}`);
  }

  async function stopSharing() {
    "use server";
    const id = await ownerOnly();
    if (id) await disableInvites(id);
    revalidatePath(`/trip/${slug}`);
  }

  async function remove(formData: FormData) {
    "use server";
    const id = await ownerOnly();
    const userId = String(formData.get("userId") ?? "");
    if (id && /^[0-9a-f-]{36}$/i.test(userId)) await removeTripMember(id, userId);
    revalidatePath(`/trip/${slug}`);
  }

  return (
    <section className="mt-12 max-w-2xl rounded-md border border-ink/[0.08] bg-cream p-5 shadow-sm">
      <h2 className="font-display text-xl text-forest">Travelling with others?</h2>
      <p className="mt-1 text-sm text-neutral-600">
        Anyone signed in with this link can tick places, add memories and log spending.
      </p>

      {link ? (
        <>
          <input
            readOnly
            value={link}
            aria-label="Invite link"
            className="mt-3 w-full rounded-md border border-ink/10 bg-surface px-3 py-2 text-xs text-forest"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <form action={newLink}>
              <SubmitButton pendingLabel="Making a link…" className="rounded-full border border-ink/12 px-4 py-1.5 text-xs text-forest hover:border-clay">
                Make a new link
              </SubmitButton>
            </form>
            <form action={stopSharing}>
              <SubmitButton pendingLabel="Stopping…" className="rounded-full px-4 py-1.5 text-xs text-neutral-600 hover:text-clay">
                Stop sharing
              </SubmitButton>
            </form>
          </div>
          <p className="mt-2 text-[11px] text-neutral-500">
            A new link, or stopping, turns off the old one. People already on the trip stay until
            you remove them.
          </p>
        </>
      ) : (
        <form action={newLink} className="mt-3">
          <SubmitButton pendingLabel="Creating your link…" className="rounded-md bg-forest px-5 py-2 text-sm font-bold text-white hover:opacity-90">
            Create an invite link
          </SubmitButton>
        </form>
      )}

      {members.length > 0 && (
        <ul className="mt-4 space-y-2 border-t border-ink/[0.06] pt-4">
          {members.map((m) => (
            <li key={m.userId} className="flex items-center gap-3 text-sm">
              <Avatar image={m.image} email={m.email} size={28} className="bg-surface text-forest" />
              <span className="min-w-0 flex-1 truncate text-neutral-700">{m.email}</span>
              <form action={remove}>
                <input type="hidden" name="userId" value={m.userId} />
                <SubmitButton pendingLabel="Removing…" className="text-xs text-neutral-500 hover:text-clay">
                  Remove
                </SubmitButton>
              </form>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
