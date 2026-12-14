"use client";

// The 5-step face scale (Not great → Amazing): a radiogroup of real buttons,
// one tab stop, arrows move and choose (lib/feedback/faces.ts). Tapping a
// face chooses it – the card saves it straight away.
import { useRef } from "react";
import { Annoyed, Frown, Laugh, Meh, Smile, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { FACE_LABELS, RATINGS, faceForKey, tabbableFace, type Rating } from "@/lib/feedback/faces";

const ICONS: Record<Rating, LucideIcon> = { 1: Frown, 2: Annoyed, 3: Meh, 4: Smile, 5: Laugh };

// Chosen face: a colour per step (dark text where the colour is light), so the choice reads at a glance.
const CHOSEN: Record<Rating, string> = {
  1: "bg-esn-orange text-gray-900 border-esn-orange",
  2: "bg-amber-300 text-gray-900 border-amber-300",
  3: "bg-[#A9A6F5] text-gray-900 border-[#A9A6F5]",
  4: "bg-esn-accent text-gray-900 border-esn-accent",
  5: "bg-esn-magenta text-white border-esn-magenta",
};

export function FaceScale({ value, onChange, label, disabled }: { value: Rating | null; onChange: (rating: Rating) => void; label: string; disabled?: boolean }) {
  const refs = useRef<Partial<Record<Rating, HTMLButtonElement | null>>>({});
  const tabbable = tabbableFace(value);

  function choose(rating: Rating, focus = false) {
    if (focus) refs.current[rating]?.focus();
    if (rating !== value) onChange(rating);
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      className="grid grid-cols-5 gap-1.5"
      onKeyDown={(e) => {
        if (disabled) return;
        const next = faceForKey(value, e.key);
        if (next === null) return;
        e.preventDefault();
        choose(next, true);
      }}
    >
      {RATINGS.map((r) => {
        const Icon = ICONS[r];
        const checked = value === r;
        return (
          <button
            key={r}
            ref={(el) => {
              refs.current[r] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={FACE_LABELS[r]}
            tabIndex={r === tabbable ? 0 : -1}
            disabled={disabled}
            onClick={() => choose(r)}
            data-testid={`face-${r}`}
            className={cn(
              "flex min-h-[4.5rem] flex-col items-center justify-start gap-1 rounded-2xl border-2 px-0.5 pb-1.5 pt-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-esn focus-visible:ring-offset-2 disabled:opacity-60",
              checked ? CHOSEN[r] : "border-gray-200 bg-gray-50 text-gray-600 hover:border-gray-400 hover:text-gray-900"
            )}
          >
            <Icon className="h-8 w-8 shrink-0" strokeWidth={checked ? 2.25 : 1.75} aria-hidden="true" />
            <span className="text-center text-[11px] font-medium leading-tight">{FACE_LABELS[r]}</span>
          </button>
        );
      })}
    </div>
  );
}
