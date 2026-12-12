import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { getTripBySlug } from "@/modules/trip/queries";
import { joinTrip } from "@/modules/trip/members";
import { allow } from "@/modules/ratelimit";
import SubmitButton from "@/components/SubmitButton";

export const dynamic = "force-dynamic";

/**
 * Landing page for a co-traveller invite. Joining is a button, not a side
 * effect of opening the link, so a link preview or prefetch never adds anyone.
 */
export default async function JoinTripPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ t?: string; error?: string }>;
}) {
  const { slug } = await params;
  const { t: token = "", error } = await searchParams;
  const trip = await getTripBySlug(slug);
  if (!trip) notFound();

  const session = await auth();

  // The token travels in the form, not a closure: it is the one value the
  // action must read exactly as the link carried it.
  async function join(formData: FormData) {
    "use server";
    const token = String(formData.get("t") ?? "");
    const here = `/trip/${slug}/join?t=${encodeURIComponent(token)}`;
    const current = await auth();
    if (!current?.user?.id) redirect(`/signin?from=${encodeURIComponent(here)}`);
    if (!(await allow("write"))) redirect(`${here}&error=busy`);
    const target = await getTripBySlug(slug);
    if (!target) notFound();
    const result = await joinTrip(target, current.user.id, token);
    if (result === "invalid") redirect(`${here}&error=invalid`);
    redirect(`/trip/${slug}`);
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-paper px-6">
      <div className="max-w-md text-center">
        <p className="text-xs text-clay font-semibold">You&apos;re invited</p>
        <h1 className="mt-3 font-display text-4xl text-forest">
          Join a {trip.days}-day trip to {trip.countryName}
        </h1>
        <p className="mt-4 text-neutral-700">
          Co-travellers can tick off places, add photos and notes, and log spending. The passport
          is shared by everyone on the trip.
        </p>

        {error === "invalid" && (
          <p role="alert" className="mt-4 rounded-md bg-accent-100 px-4 py-3 text-sm text-forest">
            This invite link has been replaced or switched off. Ask for a new one.
          </p>
        )}
        {error === "busy" && (
          <p role="alert" className="mt-4 rounded-md bg-accent-100 px-4 py-3 text-sm text-forest">
            Too many attempts — try again in a minute.
          </p>
        )}

        <form action={join} className="mt-8">
          <input type="hidden" name="t" value={token} />
          <SubmitButton
            pendingLabel="Joining…"
            className="rounded-md bg-clay px-8 py-3 font-display text-cream transition hover:bg-accent-600"
          >
            {session?.user ? "Join this trip" : "Sign in to join"}
          </SubmitButton>
        </form>
        <Link href={`/trip/${slug}`} className="mt-4 inline-block text-sm text-neutral-600 hover:text-clay">
          Just look at the itinerary
        </Link>
      </div>
    </main>
  );
}
