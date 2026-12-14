"use client";

// The global "Thank someone" (spec "Navigation"): a primary button in the
// header bar on wide screens, a floating button above the tab bar on
// phones. Hidden on the compose page itself – and the floating one on the
// boards, whose own sticky button does the same.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heart, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

export function ThankSomeone({ variant }: { variant: "header" | "fab" }) {
  const pathname = usePathname();
  if (pathname === "/sugar/new") return null;
  if (variant === "header") {
    return (
      <Link
        href="/sugar/new"
        title="Thank someone"
        className="hidden h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-esn-magenta px-2.5 text-sm font-semibold text-white shadow-sm transition-transform hover:scale-[1.05] hover:bg-[#C70077] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none lg:inline-flex 2xl:px-3.5"
        data-testid="thank-someone"
      >
        <Heart className="h-4 w-4" fill="currentColor" aria-hidden="true" />
        {/* The header bar is full below 1536 px: the heart alone there (named for screen readers). */}
        <span className="sr-only 2xl:not-sr-only">Thank someone</span>
      </Link>
    );
  }
  if (pathname === "/sugar" || pathname.startsWith("/sugar/")) return null;
  return (
    <Link
      href="/sugar/new"
      className={cn(
        "fixed bottom-[calc(4rem+env(safe-area-inset-bottom)+1rem)] right-4 z-30 flex items-center gap-2 rounded-full bg-esn-magenta px-[18px] py-3.5 text-[15px] font-semibold text-white shadow-[0_8px_20px_rgba(236,0,140,.35)] transition-transform active:scale-95 motion-reduce:transition-none lg:hidden"
      )}
      data-testid="thank-someone-fab"
    >
      <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
      Thank someone
    </Link>
  );
}
