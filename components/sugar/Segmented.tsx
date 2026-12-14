"use client";

// A segmented control as a real radio group (spec "Accessibility"): native
// radios – one tab stop, arrow keys move – styled as a track with the
// chosen segment raised.
import { useId } from "react";
import { cn } from "@/lib/utils";

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  name,
  className,
}: {
  /** The group's name for screen readers ("Visibility"). */
  label: string;
  value: T;
  options: { value: T; label: string; testId?: string }[];
  onChange: (value: T) => void;
  name?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cn("grid gap-1 rounded-xl bg-[#E8E4EE] p-1", className)} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => {
        const checked = o.value === value;
        return (
          <label
            key={o.value}
            className={cn(
              "relative flex min-h-10 cursor-pointer items-center justify-center rounded-[9px] px-2 py-2 text-center text-[13px] leading-tight transition-colors sm:text-sm",
              "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-esn-accent",
              checked ? "bg-white font-semibold text-[#1D1B3A] shadow-sm" : "font-medium text-[#5E5A72] hover:text-[#1D1B3A]"
            )}
            data-testid={o.testId}
          >
            <input type="radio" name={name ?? id} value={o.value} checked={checked} onChange={() => onChange(o.value)} className="sr-only" />
            {o.label}
          </label>
        );
      })}
    </div>
  );
}
