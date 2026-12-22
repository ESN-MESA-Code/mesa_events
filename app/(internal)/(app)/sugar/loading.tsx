import { SkeletonNotes, SUGAR_PAGE } from "@/components/sugar/BoardChrome";

// While a board loads: the header's shape and placeholder notes.
export default function Loading() {
  return (
    <div className={`${SUGAR_PAGE} space-y-6`} role="status" aria-label="Loading the board">
      <div className="flex items-center gap-3">
        <div className="h-11 w-11 rounded-xl bg-white" />
        <div className="sugar-skeleton h-6 w-56 rounded-full" />
      </div>
      <div className="sugar-skeleton h-12 rounded-xl lg:w-[22rem]" />
      <SkeletonNotes />
    </div>
  );
}
