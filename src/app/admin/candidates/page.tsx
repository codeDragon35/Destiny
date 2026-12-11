import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { isModerator } from "@/modules/candidates/rules";
import { pendingClusters, setCandidateStatus } from "@/modules/candidates/queries";

export const dynamic = "force-dynamic";

async function requireModerator() {
  const session = await auth();
  if (!session?.user) redirect("/signin?from=/admin/candidates");
  // Not found rather than forbidden: do not advertise that the page exists.
  if (!isModerator(session.user.email, process.env.ADMIN_EMAILS)) notFound();
}

/**
 * Review queue for traveller-reported places. Grouped by distance so several
 * independent reports of one spot read as one candidate. "Promote" records the
 * decision only — the place is then seeded by hand with a verified Wikidata QID,
 * exactly like every other place. Name search is what once put a Jerusalem
 * photo on a Xi'an place.
 */
export default async function CandidatesPage() {
  await requireModerator();
  const clusters = await pendingClusters();

  async function decide(formData: FormData) {
    "use server";
    await requireModerator();
    const status = formData.get("status");
    if (status !== "promoted" && status !== "rejected") return;
    const ids = String(formData.get("ids") ?? "")
      .split(",")
      .filter((id) => /^[0-9a-f-]{36}$/i.test(id));
    await setCandidateStatus(ids, status);
    revalidatePath("/admin/candidates");
  }

  return (
    <main className="min-h-dvh bg-paper px-6 py-12 sm:px-10">
      <p className="text-xs uppercase tracking-[0.18em] text-clay">Moderation</p>
      <h1 className="mt-2 font-display text-4xl text-forest">Reported places</h1>
      <p className="mt-3 max-w-2xl text-sm text-neutral-700">
        Ordered by how many different travellers reported the same spot. Promoting marks it for
        seeding; add it to <code>src/db/seed-data</code> with a verified QID.
      </p>

      {clusters.length === 0 ? (
        <p className="mt-10 text-neutral-600">Nothing waiting.</p>
      ) : (
        <ul className="mt-10 space-y-4">
          {clusters.map((c) => (
            <li key={c.ids.join()} className="rounded-md border border-ink/[0.08] bg-cream p-5 shadow-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="font-display text-xl text-forest">{c.names.join(" / ")}</h2>
                <span className="text-xs text-neutral-600">
                  {c.reporters} traveller{c.reporters === 1 ? "" : "s"} · {c.reports} report
                  {c.reports === 1 ? "" : "s"}
                </span>
              </div>
              {c.lat !== null && c.lng !== null ? (
                <p className="mt-1 text-sm text-neutral-700">
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${c.lat}&mlon=${c.lng}#map=15/${c.lat}/${c.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-clay hover:underline"
                  >
                    {c.lat.toFixed(4)}, {c.lng.toFixed(4)}
                  </a>
                  {c.nearestPlace && (
                    <span className="text-neutral-500">
                      {" "}
                      · {c.nearestKm} km from {c.nearestPlace}
                      {c.nearestKm !== null && c.nearestKm < 0.5 ? " — may already be listed" : ""}
                    </span>
                  )}
                </p>
              ) : (
                <p className="mt-1 text-sm text-neutral-500">No location given.</p>
              )}
              {c.hints.length > 0 && (
                <p className="mt-2 text-sm text-neutral-700">Collectible reported: {c.hints.join("; ")}</p>
              )}
              {c.images.length > 0 && (
                <div className="mt-3 flex gap-2 overflow-x-auto">
                  {c.images.map((img) => (
                    <img key={img} src={`/api/uploads/${img}`} alt="" className="h-24 w-32 rounded-sm object-cover" />
                  ))}
                </div>
              )}
              <div className="mt-4 flex gap-2">
                {(["promoted", "rejected"] as const).map((status) => (
                  <form key={status} action={decide}>
                    <input type="hidden" name="ids" value={c.ids.join(",")} />
                    <input type="hidden" name="status" value={status} />
                    <button
                      className={`rounded-full px-4 py-1.5 text-xs ${
                        status === "promoted"
                          ? "bg-forest text-cream"
                          : "border border-ink/12 text-neutral-700 hover:border-clay"
                      }`}
                    >
                      {status === "promoted" ? "Promote for seeding" : "Reject"}
                    </button>
                  </form>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
