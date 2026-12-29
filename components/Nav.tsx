"use client";

// The main navigation (shell redesign 2026-11-04, design canvas "MESA Home
// Redesign"). Wide screens: one header bar – the personal pages, then the
// team pages behind a "Team" menu. Phones and tablets: a tab bar at the
// bottom (Home, My events, Calendar, Ideas) whose "Menu" opens every page,
// the team pages as their own group. With the appreciation features on, Sugar
// (heart, unread badge) takes Ideas' tab; Ideas stays in the Menu (2026-12-13).
import { useCallback, useEffect, useRef, useState } from "react";
import { HoverLink } from "@/components/HoverLink";
import { usePathname } from "next/navigation";
import { CalendarDays, ChevronDown, Heart, House, Lightbulb, Menu, Ticket, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { isActive, type Navigation, type NavItem } from "@/lib/nav";

function Badge({ text, label }: { text: string; label?: string }) {
  return (
    <>
      <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold tabular-nums leading-none text-gray-900" aria-hidden="true">
        {text}
      </span>
      <span className="sr-only">({label ?? "needs your answer"})</span>
    </>
  );
}

/** Closes a popover on outside clicks, Escape and navigation. */
function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  useEffect(() => close(), [pathname]); // eslint-disable-line react-hooks/exhaustive-deps -- close on navigation only
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

// The header bar's items (redesign 2026-12-20): a lighter pill with a hairline for the current page, a faint one on hover, a white focus ring on the blue.
const BAR_ITEM =
  "flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white xl:px-3";
const BAR_ACTIVE = "bg-white/[0.16] font-semibold text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.14)]";
const BAR_IDLE = "text-white/75 hover:bg-white/[0.08] hover:text-white";

function BarLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isActive(pathname, item.href);
  return (
    <HoverLink
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        BAR_ITEM,
        active ? BAR_ACTIVE : BAR_IDLE
      )}
    >
      {item.label}
      {item.badge && <Badge text={item.badge} label={item.badgeLabel} />}
    </HoverLink>
  );
}

/** The team pages behind one button in the header bar. */
function TeamMenu({ items, pathname }: { items: NavItem[]; pathname: string }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss(open, close);
  const active = items.some((i) => isActive(pathname, i.href));
  return (
    <div ref={ref} className="relative" data-testid="nav-team">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="team-menu"
        className={cn(
          BAR_ITEM,
          "gap-1",
          active || open ? BAR_ACTIVE : BAR_IDLE
        )}
      >
        Team
        <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open && (
        <ul id="team-menu" className="absolute left-0 z-30 mt-2 w-60 overflow-hidden rounded-xl border border-gray-200 bg-white p-1.5 text-sm text-gray-800 shadow-xl shadow-esn/10">
          {items.map((item) => {
            const current = isActive(pathname, item.href);
            return (
              <li key={item.href}>
                <HoverLink
                  href={item.href}
                  aria-current={current ? "page" : undefined}
                  className={cn("block rounded-lg px-3 py-2 transition-colors hover:bg-gray-50 focus-visible:bg-gray-50 focus-visible:outline-none", current && "bg-esn/[0.06] font-semibold text-esn")}
                >
                  {item.label}
                </HoverLink>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** The header bar's navigation (wide screens only). */
export default function Nav({ nav }: { nav: Navigation }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="hidden min-w-0 items-center gap-0.5 lg:flex">
      {nav.personal.map((item) => (
        <BarLink key={item.href} item={item} pathname={pathname} />
      ))}
      {nav.team.length > 0 && <TeamMenu items={nav.team} pathname={pathname} />}
    </nav>
  );
}

type Tab = { href: string; label: string; icon: LucideIcon };

const TABS: Tab[] = [
  { href: "/", label: "Home", icon: House },
  { href: "/me", label: "My events", icon: Ticket },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/ideas", label: "Ideas", icon: Lightbulb },
];

/** The tabs: Sugar instead of Ideas when the navigation has it (appreciation on). */
export function bottomTabs(nav: Navigation): Tab[] {
  if (!nav.personal.some((i) => i.href === "/sugar")) return TABS;
  return [...TABS.slice(0, 3), { href: "/sugar", label: "Sugar", icon: Heart }];
}

function SheetLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isActive(pathname, item.href);
  return (
    <HoverLink
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn("flex min-h-11 items-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors", active ? "bg-esn/[0.07] font-semibold text-esn" : "text-gray-800 hover:bg-gray-50")}
    >
      {item.label}
      {item.badge && <Badge text={item.badge} label={item.badgeLabel} />}
    </HoverLink>
  );
}

/** The tab bar at the bottom of phones and tablets; "Menu" opens every page. */
export function BottomTabs({ nav }: { nav: Navigation }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss(open, close);
  const tabs = bottomTabs(nav);
  // The Menu's dot: something behind it needs an answer (tabs show their own badge).
  const pending = nav.personal.some((i) => i.badge && !tabs.some((t) => t.href === i.href));
  const badgeOf = (href: string) => nav.personal.find((i) => i.href === href);
  // Menu is "current" on the pages that have no tab of their own.
  const onTab = tabs.some((t) => isActive(pathname, t.href));
  const tab = "flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold";
  return (
    <div ref={ref} className="lg:hidden" id="bottom-tabs">
      {open && <div className="fixed inset-0 z-30 bg-black/30" aria-hidden="true" />}
      {open && (
        <div
          id="mobile-nav"
          className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 max-h-[70vh] space-y-3 overflow-y-auto rounded-t-2xl border-t border-gray-200 bg-white px-3 pb-3 pt-4 shadow-2xl"
        >
          <ul className="grid grid-cols-2 gap-1">
            {nav.personal.map((item) => (
              <li key={item.href}>
                <SheetLink item={item} pathname={pathname} />
              </li>
            ))}
          </ul>
          {nav.team.length > 0 && (
            <div>
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">Team</p>
              <ul className="grid grid-cols-2 gap-1">
                {nav.team.map((item) => (
                  <li key={item.href}>
                    <SheetLink item={item} pathname={pathname} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      <nav aria-label="Tabs" className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(4rem+env(safe-area-inset-bottom))] border-t border-gray-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-[backdrop-filter]:bg-white/85">
        {tabs.map(({ href, label, icon: Icon }) => {
          const active = !open && isActive(pathname, href);
          const item = badgeOf(href);
          return (
            <HoverLink key={href} href={href} aria-current={active ? "page" : undefined} className={cn(tab, "relative", active ? "text-esn" : "text-gray-600")}>
              {/* The current tab's icon sits on a tinted pill, so it is not told by colour alone. */}
              <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition-colors", active && "bg-esn/[0.09]")}>
                <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.4 : 2} aria-hidden="true" />
              </span>
              {label}
              {item?.badge && (
                <>
                  <span className="absolute left-[calc(50%+6px)] top-1 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] font-bold leading-4 text-gray-900 ring-2 ring-white" aria-hidden="true">
                    {item.badge}
                  </span>
                  <span className="sr-only">({item.badgeLabel ?? "needs your answer"})</span>
                </>
              )}
            </HoverLink>
          );
        })}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="mobile-nav"
          className={cn(tab, "relative", open || !onTab ? "text-esn" : "text-gray-600")}
        >
          <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition-colors", (open || !onTab) && "bg-esn/[0.09]")}>
            {open ? <X className="h-[22px] w-[22px]" aria-hidden="true" /> : <Menu className="h-[22px] w-[22px]" aria-hidden="true" />}
          </span>
          Menu
          {pending && !open && <span className="absolute right-[calc(50%-18px)] top-2 h-2 w-2 rounded-full bg-accent ring-2 ring-white" aria-label="something needs your answer" />}
        </button>
      </nav>
    </div>
  );
}
