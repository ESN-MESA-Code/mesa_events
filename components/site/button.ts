// Button styles of the public website (also used by its client components).
import { cn } from "@/lib/utils";

export type Variant = "primary" | "outline-light" | "outline-dark" | "dark" | "light";

const VARIANTS: Record<Variant, string> = {
  // Magenta with white text: bold and at least 19 px (WCAG large text).
  primary: "bg-magenta text-paper hover:bg-[#C4006F]",
  "outline-light": "border-2 border-paper text-paper hover:bg-paper hover:text-blue",
  "outline-dark": "border-2 border-blue text-blue hover:bg-blue hover:text-paper",
  dark: "bg-blue text-paper hover:bg-ink",
  light: "bg-paper text-blue hover:bg-ink hover:text-paper",
};

export function buttonClass(variant: Variant = "primary", className?: string) {
  return cn(
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 py-3 text-[19px] font-black leading-tight transition-colors duration-200 ease-out",
    VARIANTS[variant],
    className
  );
}

