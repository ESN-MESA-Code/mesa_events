import Link from "next/link";
import { cn } from "@/lib/utils";

export interface Segment {
  key: string;
  label: string;
  href: string;
  count?: number;
  current: boolean;
  testId?: string;
}

/** Views of one page side by side ("Open 7 | Booked 4 | Set aside 8"), lighter than the Finance tabs above them. */
export function Segments({ label, items, testId }: { label: string; items: Segment[]; testId?: string }) {
  return (
    <nav aria-label={label} className="inline-flex max-w-full flex-wrap gap-0.5 rounded-lg bg-gray-200/60 p-0.5" data-testid={testId}>
      {items.map((i) => (
        <Link
          key={i.key}
          href={i.href}
          aria-current={i.current ? "page" : undefined}
          data-testid={i.testId}
          className={cn("rounded-md px-3 py-1.5 text-sm font-medium", i.current ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900")}
        >
          {i.label}
          {i.count !== undefined && <span className="ml-1.5 text-xs font-normal tabular-nums text-gray-500">{i.count}</span>}
        </Link>
      ))}
    </nav>
  );
}
