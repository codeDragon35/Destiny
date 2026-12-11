import Link from "next/link";
import { auth } from "@/auth";
import Avatar from "@/components/Avatar";

const ITEMS = [
  { href: "/explore", label: "Explore", icon: "◎" },
  { href: "/plan", label: "Plan", icon: "✎" },
  { href: "/trips", label: "Trip", icon: "◇" },
  { href: "/passport", label: "Passport", icon: "▤" },
];

/** Forest rail carrying the primary navigation, per the mockups. */
export default async function Sidebar() {
  const session = await auth();
  const profileHref = session?.user ? "/profile" : "/signin";
  const profileLabel = session?.user ? "Profile" : "Sign in";

  return (
    <>
    {/* Phones get a bottom bar: the rail is hidden below md, and a travel app
        is mostly used on a phone, on the road. */}
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-cream/10 bg-forest px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 md:hidden print:hidden"
    >
      {ITEMS.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="flex flex-col items-center gap-0.5 px-2 text-cream/70 hover:text-cream"
        >
          <span aria-hidden className="text-lg leading-none">
            {item.icon}
          </span>
          <span className="text-[10px]">{item.label}</span>
        </Link>
      ))}
      <Link href={profileHref} aria-label={profileLabel} className="px-2">
        <Avatar
          image={session?.user?.image}
          email={session?.user?.email}
          size={28}
          className="border border-cream/30 text-cream/80"
        />
      </Link>
    </nav>
    <div aria-hidden className="h-16 w-0 shrink-0 md:hidden" />
    <nav className="sticky top-0 hidden h-dvh w-16 shrink-0 flex-col items-center justify-between bg-forest py-5 md:flex">
      <div className="flex flex-col items-center gap-6">
        <Link
          href="/"
          className="grid h-9 w-9 place-items-center rounded-full bg-clay font-display text-cream"
          aria-label="Destiny home"
        >
          D
        </Link>

        <ul className="flex flex-col items-center gap-5">
          {ITEMS.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="flex flex-col items-center gap-1 text-cream/60 transition hover:text-cream"
              >
                <span aria-hidden className="text-lg leading-none">
                  {item.icon}
                </span>
                <span className="text-[9px] tracking-wide">{item.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <Link href={profileHref} aria-label={profileLabel} className="transition hover:opacity-90">
        <Avatar
          image={session?.user?.image}
          email={session?.user?.email}
          size={32}
          className="border border-cream/30 text-cream/80"
        />
      </Link>
    </nav>
    </>
  );
}
