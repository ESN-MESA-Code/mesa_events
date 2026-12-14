// The frame of a board page (spec "Desktop and mobile layouts"): back
// button and title, the Sugar | Together switch on phones (Together has no
// tab of its own in the bar), Public / Private tabs, the "Thank someone"
// button on wide screens and the sticky "Pass some sugar on" / "Thank
// <name>" button on phones. Server component.
import Link from "next/link";
import { ChevronLeft, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

export const SUGAR_PAGE = "mx-auto w-full max-w-[1120px]";

/** Sugar | Together on phones – Together sits behind Sugar (the tab bar is full). */
export function SugarSectionTabs({ current }: { current: "sugar" | "together" }) {
  const tab = (active: boolean) =>
    cn("flex min-h-10 items-center justify-center rounded-[9px] px-3 text-sm", active ? "bg-white font-semibold text-[#1D1B3A] shadow-sm" : "font-medium text-[#5E5A72] hover:text-[#1D1B3A]");
  return (
    <nav aria-label="Appreciation" className="grid grid-cols-2 gap-1 rounded-xl bg-[#E8E4EE] p-1 lg:hidden">
      <Link href="/sugar" aria-current={current === "sugar" ? "page" : undefined} className={tab(current === "sugar")}>
        Sugar
      </Link>
      <Link href="/together" aria-current={current === "together" ? "page" : undefined} className={tab(current === "together")}>
        Together
      </Link>
    </nav>
  );
}

export function BoardHeader({
  title,
  subtitle,
  back = { href: "/", label: "Back to Home" },
  action,
  aside,
}: {
  title: string;
  subtitle?: React.ReactNode;
  back?: { href: string; label: string };
  /** The wide-screen button ("Thank someone", "Thank Jonas"). */
  action?: { href: string; label: string };
  aside?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">
      <Link href={back.href} aria-label={back.label} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[#1D1B3A] shadow-sm hover:bg-gray-50">
        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
      </Link>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[22px] font-extrabold leading-tight tracking-tight text-[#1D1B3A] lg:text-2xl">{title}</h1>
        {subtitle && <div className="text-[13px] text-[#5E5A72]">{subtitle}</div>}
      </div>
      {aside}
      {action && (
        <Link href={action.href} className="hidden shrink-0 items-center gap-1.5 rounded-2xl bg-esn-magenta px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#C70077] lg:inline-flex" data-testid="board-thank">
          <Plus className="h-4 w-4" aria-hidden="true" />
          {action.label}
        </Link>
      )}
    </div>
  );
}

/** Public | Private · only you, as links (each tab is its own page of the board). */
export function BoardTabs({ base, tab, privateLabel = "Private · only you" }: { base: string; tab: "public" | "private"; privateLabel?: string }) {
  const cls = (active: boolean) =>
    cn("flex min-h-10 items-center justify-center rounded-[9px] px-4 text-sm", active ? "bg-white font-semibold text-[#1D1B3A] shadow-sm" : "font-medium text-[#5E5A72] hover:text-[#1D1B3A]");
  return (
    <nav aria-label="Board" className="grid grid-cols-2 gap-1 rounded-xl bg-[#E8E4EE] p-1 lg:inline-grid lg:min-w-[22rem]" data-testid="board-tabs">
      <Link href={base} aria-current={tab === "public" ? "page" : undefined} className={cls(tab === "public")} scroll={false}>
        Public
      </Link>
      <Link href={`${base}?tab=private`} aria-current={tab === "private" ? "page" : undefined} className={cls(tab === "private")} scroll={false}>
        {privateLabel}
      </Link>
    </nav>
  );
}

/** The sticky button at the bottom on phones (above the tab bar). */
export function StickyThank({ href, label }: { href: string; label: string }) {
  return (
    <>
      <div className="h-20 lg:hidden" aria-hidden="true" />
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 px-4 pb-3 lg:hidden">
        <Link href={href} className="flex items-center justify-center gap-2 rounded-2xl bg-[#1D1B3A] px-4 py-4 text-[15px] font-semibold text-white shadow-lg" data-testid="sticky-thank">
          <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
          {label}
        </Link>
      </div>
    </>
  );
}

/** A warm little scene for empty boards: three pinned notes, a heart, stars in the pretzel's colours. */
export function EmptyIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 140" className={className} aria-hidden="true">
      <g className="motion-safe:animate-[sugar-float_6s_ease-in-out_infinite]">
        <rect x="28" y="34" width="74" height="78" rx="12" fill="#E3F5FC" transform="rotate(-8 65 73)" />
        <rect x="118" y="30" width="74" height="78" rx="12" fill="#EEF6E2" transform="rotate(7 155 69)" />
        <rect x="70" y="22" width="80" height="88" rx="13" fill="#FBE3F1" />
        <rect x="84" y="42" width="44" height="5" rx="2.5" fill="#1D1B3A" opacity=".18" />
        <rect x="84" y="54" width="52" height="5" rx="2.5" fill="#1D1B3A" opacity=".13" />
        <rect x="84" y="66" width="34" height="5" rx="2.5" fill="#1D1B3A" opacity=".1" />
        <path d="M110 98c-9-6-13-11-11-16 2-4 7-4 11 0 4-4 9-4 11 0 2 5-2 10-11 16z" fill="#EC008C" />
        <circle cx="110" cy="20" r="4" fill="#F47B20" />
      </g>
      <path d="M30 16l2.4 5.2 5.6.5-4.3 3.7 1.3 5.5L30 28l-5 2.9 1.3-5.5-4.3-3.7 5.6-.5z" fill="#00AEEF" />
      <path d="M196 104l1.8 3.9 4.2.4-3.2 2.8 1 4.1-3.8-2.2-3.8 2.2 1-4.1-3.2-2.8 4.2-.4z" fill="#7AC143" />
      <path d="M186 18l1.4 3 3.2.3-2.4 2.1.7 3.1-2.9-1.7-2.9 1.7.7-3.1-2.4-2.1 3.2-.3z" fill="#F47B20" />
      <circle cx="16" cy="96" r="3" fill="#A9A6F5" />
      <circle cx="204" cy="62" r="2.5" fill="#EC008C" />
    </svg>
  );
}

export function EmptyBoard({ text, action }: { text: string; action?: { href: string; label: string } }) {
  return (
    <div className="flex flex-col items-center rounded-3xl border border-dashed border-[#CFC8DA] bg-white/70 px-6 py-10 text-center" data-testid="board-empty">
      <EmptyIllustration className="h-32 w-auto" />
      <p className="mt-4 max-w-sm text-[15px] text-[#1D1B3A]">{text}</p>
      {action && (
        <Link href={action.href} className="mt-4 inline-flex items-center gap-1.5 rounded-2xl bg-esn-magenta px-4 py-2.5 text-sm font-semibold text-white transition-transform hover:scale-[1.03] hover:bg-[#C70077] motion-reduce:transition-none">
          <Plus className="h-4 w-4" aria-hidden="true" />
          {action.label}
        </Link>
      )}
    </div>
  );
}

/** Placeholder cards while a board loads (route loading UI, "Load more"). */
export function SkeletonNotes({ count = 6 }: { count?: number }) {
  const heights = [148, 196, 124, 172, 210, 136, 160, 188];
  return (
    <div className="columns-2 gap-2.5 sm:gap-3 lg:columns-3 xl:columns-4" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="mb-2.5 break-inside-avoid rounded-2xl bg-white/70 p-3 sm:mb-3" style={{ height: heights[i % heights.length] }}>
          <div className="sugar-skeleton h-3 w-1/2 rounded-full" />
          <div className="sugar-skeleton mt-4 h-3 w-full rounded-full" />
          <div className="sugar-skeleton mt-2 h-3 w-5/6 rounded-full" />
          <div className="sugar-skeleton mt-2 h-3 w-2/3 rounded-full" />
        </div>
      ))}
    </div>
  );
}
