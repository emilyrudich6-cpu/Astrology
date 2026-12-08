"use client";
// The main navigation. The active tab comes from the route on screen (not a hard-coded link), so direct links,
// nested pages, refresh and browser back/forward all show the right tab.
import Link from "next/link";
import { usePathname } from "next/navigation";

type Item = { href: string; label: string; /** the route prefixes that count as this tab */ match: string[]; className?: string };

/** A route is on a tab when it is one of its prefixes or a page nested under one */
export const isOnTab = (pathname: string, match: string[]) =>
  match.some(m => pathname === m || pathname.startsWith(`${m}/`));

export default function SiteNav({ signedIn, admin }: { signedIn: boolean; admin: boolean }) {
  const pathname = usePathname() || "/";
  const plans: Item = { href: "/plans", label: "Plans", match: ["/plans"], className: "plans" };
  const today: Item = { href: "/today", label: "Today", match: ["/today"] };
  const signIn: Item = { href: "/login?mode=signin", label: "Sign in", match: ["/login"] };
  const friends: Item = { href: "/friends", label: "Friends", match: ["/friends"] };
  const admins: Item = { href: "/admin", label: "Admin", match: ["/admin"] };
  // A saved chart opened from My Charts keeps My Charts highlighted
  const charts: Item = { href: "/dashboard", label: "My Charts", match: ["/dashboard", "/reading"] };
  const items = signedIn ? [plans, today, friends, ...(admin ? [admins] : []), charts] : [plans, today, signIn];

  return (
    <nav className="nav" aria-label="Main">
      {items.map(item => {
        const active = isOnTab(pathname, item.match);
        return (
          <Link key={item.href} href={item.href} className={[item.className, active ? "is-active" : ""].filter(Boolean).join(" ") || undefined}
            aria-current={active ? "page" : undefined}>{item.label}</Link>
        );
      })}
    </nav>
  );
}
