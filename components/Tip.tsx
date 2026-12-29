import { cn } from "@/lib/utils";

/**
 * A short explanation beside what the pointer or the keyboard is on: put it
 * into a `group/tip relative` element. Unlike `title` it also shows on
 * keyboard focus. On touch it never shows, so nothing may be only in here.
 * Screen readers need the text on the element itself, or `id` with
 * aria-describedby.
 */
export function Tip({ children, id, end, below, className }: { children: React.ReactNode; id?: string; /** Opens to the left: for what is near the right edge. */ end?: boolean; below?: boolean; className?: string }) {
  return (
    <span
      id={id}
      aria-hidden="true"
      data-tip
      className={cn(
        "tip pointer-events-none absolute z-40 hidden w-max max-w-64 whitespace-normal rounded-lg bg-gray-900 px-2.5 py-1.5 text-left text-xs font-medium leading-snug text-white shadow-lg",
        "group-hover/tip:block group-focus-visible/tip:block group-has-focus-visible/tip:block",
        end ? "right-0" : "left-0",
        below ? "top-full mt-1.5" : "bottom-full mb-1.5",
        className
      )}
    >
      {children}
    </span>
  );
}
