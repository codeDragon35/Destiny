import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import Avatar from "@/components/Avatar";
import { storeImage } from "@/modules/media/storage";
import { allow } from "@/modules/ratelimit";
import Sidebar from "@/components/Sidebar";
import Reveal from "@/components/Reveal";
import { auth, signOut } from "@/auth";
import { listTripsForUser, passportSummary } from "@/modules/trip/queries";
import SubmitButton from "@/components/SubmitButton";

export const dynamic = "force-dynamic";

/** Profile & travel stats. */
export default async function ProfilePage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/signin?from=/profile");

  const [trips, summary] = await Promise.all([
    listTripsForUser(session.user.id),
    passportSummary(session.user.id),
  ]);

  async function setAvatar(formData: FormData) {
    "use server";
    const current = await auth();
    if (!current?.user?.id) redirect("/signin?from=/profile");
    if (!(await allow("upload"))) return;
    const file = formData.get("avatar");
    if (!(file instanceof File) || file.size === 0) return;
    const name = await storeImage(file);
    if (!name) return;
    await db.execute(sql`UPDATE users SET image = ${`/api/uploads/${name}`} WHERE id = ${current.user.id}`);
    revalidatePath("/", "layout");
  }

  async function removeAvatar() {
    "use server";
    const current = await auth();
    if (!current?.user?.id) redirect("/signin?from=/profile");
    await db.execute(sql`UPDATE users SET image = NULL WHERE id = ${current.user.id}`);
    revalidatePath("/", "layout");
  }

  const days = trips.reduce((n, t) => n + t.days, 0);
  const visited = trips.reduce((n, t) => n + t.visited, 0);

  const stats = [
    { label: "Journeys", value: trips.length },
    { label: "Days travelled", value: days },
    { label: "Places visited", value: visited },
    { label: "Stamps", value: summary.stamps },
  ];

  return (
    <div className="flex min-h-dvh bg-paper">
      <Sidebar />
      <main className="min-w-0 flex-1 px-6 py-10 sm:px-10">
        <div className="flex flex-wrap items-center gap-5">
          <Avatar
            image={session.user.image}
            email={session.user.email}
            size={64}
            className="bg-forest font-display text-cream"
          />
          <div>
            <h1 className="font-display text-4xl text-forest">
              {session.user.email?.split("@")[0]}
            </h1>
            <p className="text-sm text-neutral-600">{session.user.email}</p>
            <form action={setAvatar} className="mt-2 flex flex-wrap items-center gap-2">
              <label className="cursor-pointer rounded-full border border-ink/12 bg-cream px-3 py-1 text-xs text-forest transition hover:border-clay">
                {session.user.image ? "Change photo" : "Add a photo"}
                <input
                  type="file"
                  name="avatar"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  required
                />
              </label>
              <SubmitButton
                pendingLabel="Saving…"
                className="rounded-full bg-forest px-3 py-1 text-xs text-cream transition hover:opacity-90"
              >
                Save
              </SubmitButton>
              {session.user.image && (
                <SubmitButton
                  formAction={removeAvatar}
                  formNoValidate
                  pendingLabel="Removing…"
                  className="text-xs text-neutral-500 hover:text-clay"
                >
                  Remove
                </SubmitButton>
              )}
            </form>
          </div>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat, i) => (
            <Reveal key={stat.label} delay={i * 70} className="h-full">
              <div className="h-full rounded-md border border-ink/[0.08] bg-cream p-5 shadow-sm">
                <p className="font-display text-3xl text-clay">{stat.value}</p>
                <p className="mt-1 text-xs text-neutral-600 font-semibold">
                  {stat.label}
                </p>
              </div>
            </Reveal>
          ))}
        </div>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            href="/passport"
            className="rounded-md bg-clay px-6 py-2.5 font-display text-sm text-cream transition hover:bg-accent-600"
          >
            Open passport
          </Link>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/" });
            }}
          >
            <button
              type="submit"
              className="rounded-md border border-ink/15 px-6 py-2.5 font-display text-sm text-forest transition hover:bg-surface"
            >
              Sign out
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
