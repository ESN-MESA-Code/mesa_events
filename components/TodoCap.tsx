"use client";

// Home's To do, capped (appreciation M1, spec "Homepage order" 2): the
// first `limit` rows, the rest behind "See all" (in place – the rows are
// different kinds of things with no single page of their own).
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export function TodoCap({ rows, limit = 3 }: { rows: React.ReactNode[]; limit?: number }) {
  const [all, setAll] = useState(false);
  const hidden = rows.length - limit;
  return (
    <>
      {/* Every row is on the page; the ones past the cap wait behind "See all". */}
      <ul className={cn("border-t border-gray-100", !all && "[&>li:nth-child(n+4)]:hidden")} id="todo-rows">
        {rows}
      </ul>
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
          aria-controls="todo-rows"
          className="flex w-full items-center justify-center gap-1 border-t border-gray-100 px-4 py-2.5 text-sm font-semibold text-esn hover:bg-gray-50"
          data-testid="todo-see-all"
        >
          {all ? "Show fewer" : `See all ${rows.length}`}
          <ChevronDown className={cn("h-4 w-4 transition-transform", all && "rotate-180")} aria-hidden="true" />
        </button>
      )}
    </>
  );
}
