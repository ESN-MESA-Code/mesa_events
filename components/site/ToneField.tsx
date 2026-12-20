import type { ComponentProps, ReactNode } from "react";
import type { SiteTone } from "@/content/site/photos";
import { TINT } from "@/lib/site/bright";
import { cn } from "@/lib/utils";

/**
 * A flat surface in one ESN colour (VIM: colours as bold flat fields, one
 * colour per section; no gradients or glows – round 2026-12-19, replacing the
 * soft glows of 2026-12-14).
 * - default: white, the section only carries the tone through its content;
 * - `fill`: the whole band in the tone's pale shade (highlight bands);
 * - `card`: a rounded box in the pale shade.
 */
export function ToneField({
  children,
  className,
  as: As = "section",
  tone = "magenta",
  card = false,
  fill = false,
  ...rest
}: { children: ReactNode; as?: "section" | "header" | "div"; tone?: SiteTone; card?: boolean; fill?: boolean } & Omit<ComponentProps<"section">, "ref">) {
  const t = TINT[tone];
  return (
    <As className={cn("relative isolate text-ink", className)} style={card || fill ? { backgroundColor: t.pale } : undefined} {...rest}>
      {children}
    </As>
  );
}
