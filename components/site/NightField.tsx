import type { ReactNode } from "react";
import css from "@/components/together/together.module.css";
import { NIGHT_BG } from "@/lib/site/night";
import { cn } from "@/lib/utils";

/**
 * A full-width night-sky section: deep space with a nebula in the ESN
 * colours and a few shooting stars (decorative; still with reduced motion).
 * The stage for the Constellation, the Quilt and the month calendar.
 */
export function NightField({ children, className, shootingStars = true, ...rest }: { children: ReactNode; className?: string; shootingStars?: boolean } & React.ComponentProps<"section">) {
  return (
    <section className={cn("relative isolate overflow-hidden text-paper", className)} style={{ backgroundColor: NIGHT_BG }} {...rest}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div
          className={cn("absolute inset-0", css.nebula)}
          style={{
            background:
              "radial-gradient(45% 45% at 14% 28%, rgba(236,0,140,.2), transparent 70%), radial-gradient(42% 45% at 86% 36%, rgba(0,174,239,.18), transparent 70%), radial-gradient(40% 40% at 52% 88%, rgba(46,49,146,.6), transparent 70%)",
          }}
        />
        {shootingStars && (
          <>
            <span className={css.shoot} style={{ top: "9%", left: "76%", "--sd": "13s", "--sdl": "4s" } as React.CSSProperties} />
            <span className={css.shoot} style={{ top: "30%", left: "96%", "--sd": "17s", "--sdl": "10s" } as React.CSSProperties} />
          </>
        )}
      </div>
      {children}
    </section>
  );
}
