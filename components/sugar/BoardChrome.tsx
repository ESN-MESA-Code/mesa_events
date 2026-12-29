// The frame of a board page (spec "Desktop and mobile layouts"): the page
// header (back link on others' boards), Public / Private tabs, the "Thank someone" button on wide
// screens and the sticky "Pass some sugar on" / "Thank <name>" button on
// phones – the only places to give sugar from (besides Home's reminder).
// Server component.
import Link from "@/components/Link";
import { ArrowLeft, Plus } from "lucide-react";
import { TabBar } from "@/components/TabBar";
import { buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";

export const SUGAR_PAGE = "mx-auto w-full max-w-[1120px]";

export function BoardHeader({
  title,
  subtitle,
  back,
  action,
  aside,
}: {
  title: string;
  subtitle?: React.ReactNode;
  /** A team's or a member's board: the way back to your own (your own board is in the navigation, it has none). */
  back?: { href: string; label: string };
  /** The wide-screen button ("Thank someone", "Thank Jonas"). */
  action?: { href: string; label: string };
  aside?: React.ReactNode;
}) {
  // The same header as every other page (PageHeader; 2026-12-22 – it had a back button, a magenta button and no line under the title).
  return (
    <div>
      {back && (
        <Link href={back.href} className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-esn">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="mr-auto min-w-0">
          <h1 className="break-words text-[1.75rem] font-bold leading-tight tracking-tight text-gray-900 sm:text-[1.875rem]">{title}</h1>
          {subtitle && <div className="mt-1.5 max-w-3xl text-[15px] leading-relaxed text-gray-500">{subtitle}</div>}
        </div>
        {aside}
        {action && (
          <Link href={action.href} className={cn(buttonVariants(), "hidden lg:inline-flex")} data-testid="board-thank">
            <Plus className="h-4 w-4" aria-hidden="true" />
            {action.label}
          </Link>
        )}
      </div>
    </div>
  );
}

/** Public | Private · only you: the underlined tabs of every page with sections (each tab is its own page of the board). */
export function BoardTabs({ base, tab, privateLabel = "Private · only you" }: { base: string; tab: "public" | "private"; privateLabel?: string }) {
  return (
    <TabBar
      label="Board"
      testId="board-tabs"
      tabs={[
        { href: base, label: "Public", active: tab === "public" },
        { href: `${base}?tab=private`, label: privateLabel, active: tab === "private" },
      ]}
    />
  );
}

/** The sticky button at the bottom on phones (above the tab bar). */
export function StickyThank({ href, label }: { href: string; label: string }) {
  return (
    <>
      <div className="h-20 lg:hidden" aria-hidden="true" />
      <div data-page-bottom-bar className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 px-4 pb-3 lg:hidden">
        <Link href={href} className={cn(buttonVariants({ size: "lg" }), "w-full shadow-lg")} data-testid="sticky-thank">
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
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-10 text-center" data-testid="board-empty">
      <EmptyIllustration className="h-32 w-auto" />
      <p className="mt-4 max-w-sm text-[15px] text-gray-900">{text}</p>
      {action && (
        <Link href={action.href} className={cn(buttonVariants(), "mt-4")}>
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
