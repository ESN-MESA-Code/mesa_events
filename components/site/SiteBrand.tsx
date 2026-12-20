// The website's header mark (round 2026-12-19): the section's pretzel and an
// "ESN MESA" wordmark, as in the members' app (components/BrandMark.tsx,
// design/README.md variant B: Figtree ExtraBold "ESN", Regular "MESA").
// The official ESN section logo is not replaced: it stands unchanged in the
// footer (white on Dark Blue) and on the homepage's "What is ESN?" part, so
// every page still carries it (VIM).
import { figtree } from "@/components/fonts";
import { cn } from "@/lib/utils";

export function SiteBrand({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- the file is used unchanged */}
      <img src="/pretzel.svg" alt="" width={2200} height={1823} className="site-header-logo h-11 w-auto shrink-0 sm:h-12" />
      <span className={cn(figtree.className, "whitespace-nowrap text-[28px] leading-none tracking-[0.03em] text-blue [text-box:trim-both_cap_alphabetic] sm:text-[30px]")}>
        <span className="font-extrabold">ESN</span> <span className="font-normal">MESA</span>
      </span>
    </span>
  );
}
