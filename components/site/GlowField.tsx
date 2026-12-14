import type { ComponentProps, ReactNode } from "react";
import type { SiteTone } from "@/content/site/photos";
import css from "@/components/together/together.module.css";
import { TINT } from "@/lib/site/bright";
import { cn } from "@/lib/utils";

/**
 * The website's signature surface: white with soft, slowly breathing glows in
 * the page's ESN colour. Page tops and highlight bands stand on it. The glows
 * fade towards the top and the bottom, so sections join without a seam.
 * `card`: a rounded box on a white page, filled with the pale tone instead.
 */
export function GlowField({
  children,
  className,
  as: As = "section",
  tone = "magenta",
  card = false,
  ...rest
}: { children: ReactNode; as?: "section" | "header" | "div"; tone?: SiteTone; card?: boolean } & Omit<ComponentProps<"section">, "ref">) {
  const t = TINT[tone];
  return (
    <As className={cn("relative isolate overflow-hidden text-ink", className)} style={card ? { backgroundColor: t.pale } : undefined} {...rest}>
      <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 -z-20", !card && "[mask-image:linear-gradient(transparent,#000_18%,#000_78%,transparent)]")}>
        <div
          className={cn("absolute inset-0", css.glow)}
          style={{ background: `radial-gradient(48% 62% at 8% 40%, ${t.glow}4D, transparent 72%), radial-gradient(46% 62% at 94% 42%, ${t.second}47, transparent 72%), radial-gradient(50% 50% at 52% 88%, ${t.glow}24, transparent 72%)` }}
        />
      </div>
      {children}
    </As>
  );
}
