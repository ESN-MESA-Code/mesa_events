// Small building blocks of the public website.
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { SitePhoto, SiteTone } from "@/content/site/photos";
import { TINT } from "@/lib/site/bright";
import { Photo } from "./Photo";

import { buttonClass, type Variant } from "./button";

export { buttonClass };

/** A button-styled link; external links open in a new tab. */
export function ButtonLink({ href, variant = "primary", className, children, external, ...rest }: { href: string; variant?: Variant; className?: string; children: ReactNode; external?: boolean } & Omit<ComponentProps<"a">, "href">) {
  if (external || /^https?:\/\//.test(href)) {
    return (
      <a href={href} target="_blank" rel="noopener" className={buttonClass(variant, className)} {...rest}>
        {children}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    );
  }
  return (
    <Link href={href} className={buttonClass(variant, className)} {...rest}>
      {children}
    </Link>
  );
}

/** "All events →" style text link. */
export function ArrowLink({ href, children, className, tone = "blue" }: { href: string; children: ReactNode; className?: string; tone?: "blue" | "white" | "ink" }) {
  const toneClass = tone === "white" ? "text-paper hover:text-paper/80" : tone === "ink" ? "text-ink hover:text-blue" : "text-blue hover:text-ink";
  const external = /^https?:\/\//.test(href);
  const inner = (
    <>
      {children} <span aria-hidden="true">→</span>
      {external && <span className="sr-only"> (opens in a new tab)</span>}
    </>
  );
  const cls = cn("inline-flex min-h-11 items-center gap-1 font-black underline-offset-4 hover:underline", toneClass, className);
  return external ? (
    <a href={href} target="_blank" rel="noopener" className={cls}>
      {inner}
    </a>
  ) : (
    <Link href={href} className={cls}>
      {inner}
    </Link>
  );
}

/** Section heading: an eyebrow in a coloured bar + oversized title. */
export function SectionHeading({ eyebrow, title, id, accent = "cyan", tone = "dark", as: As = "h2", className, children }: { eyebrow?: string; title: string; id?: string; accent?: "cyan" | "magenta" | "green" | "orange" | "white"; tone?: "dark" | "light"; as?: "h1" | "h2"; className?: string; children?: ReactNode }) {
  const bar = { cyan: "bg-cyan", magenta: "bg-magenta", green: "bg-green", orange: "bg-orange", white: "bg-paper" }[accent];
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {eyebrow && (
        <p className={cn("eyebrow flex items-center gap-3", tone === "light" ? "text-[19px] text-paper" : "text-blue")}>
          <span aria-hidden="true" className={cn("inline-block h-1.5 w-10 rounded-full", bar)} />
          {eyebrow}
        </p>
      )}
      <As id={id} className={cn("display text-balance leading-[1.05]", As === "h1" ? "text-[40px] sm:text-[56px] lg:text-[56px]" : "text-[32px] sm:text-[40px] lg:text-[42px]", tone === "light" ? "text-paper" : "text-blue")}>
        {title}
      </As>
      {children}
    </div>
  );
}

/**
 * Page top for the inner pages (round 2026-12-19). With `photo`: the photo
 * full-bleed as the page's banner, the headline on a white panel that
 * overlaps its lower edge – the picture leads, the text stays on white
 * (VIM: black or Dark Blue on white, the photo in its real colours). Without
 * the photo file the banner is a flat field in the page's ESN colour.
 * Without `photo` (events, FAQ, legal): the headline on white with a short
 * bar in the page's colour.
 */
export function PageHero({ title, lead, colour = "blue", eyebrow, photo, compact = false, children }: { title: string; lead?: ReactNode; colour?: SiteTone; eyebrow?: string; photo?: SitePhoto; /** Less height: what follows is what people came for. */ compact?: boolean; children?: ReactNode }) {
  const t = TINT[colour];
  const text = (
    <>
      {eyebrow && (
        <p className="eyebrow" style={{ color: t.strong }}>
          {eyebrow}
        </p>
      )}
      <h1 className={cn("display text-[40px] leading-[1.02] text-blue [overflow-wrap:anywhere] sm:text-[56px]", compact ? "lg:text-[48px]" : "lg:text-[60px]")}>{title}</h1>
      {lead && <div className={cn("max-w-[60ch] text-[18px] leading-normal text-ink sm:text-[19px]", !compact && "lg:text-[20px]")}>{lead}</div>}
      {children}
    </>
  );
  if (!photo) {
    return (
      <header className={cn("site-container flex flex-col gap-4", compact ? "pb-4 pt-8 sm:pt-10 lg:pt-10" : "pb-8 pt-10 sm:pt-14 lg:pb-12")}>
        <span aria-hidden="true" className="h-2 w-16 rounded-full" style={{ background: t.glow }} />
        {text}
      </header>
    );
  }
  return (
    <header>
      <Photo photo={photo} priority sizes="100vw" className="h-[42svh] min-h-[260px] w-full sm:h-[48svh] lg:h-[min(58svh,560px)]" wholeClassName="bottom-20 sm:bottom-30 lg:bottom-38" />
      <div className="site-container relative -mt-16 sm:-mt-24 lg:-mt-32">
        <div className="relative flex max-w-[820px] flex-col gap-4 rounded-tr-[28px] bg-paper pr-6 before:absolute before:right-full before:top-0 before:h-full before:w-[50vw] before:bg-paper pt-7 sm:gap-5 sm:pr-10 sm:pt-9 lg:pr-14 lg:pt-11">
          <span aria-hidden="true" className="h-2 w-16 rounded-full" style={{ background: t.glow }} />
          {text}
        </div>
      </div>
    </header>
  );
}

/** Repo Markdown (content/site) rendered on the server. */
export function Prose({ html, className, lang }: { html: string; className?: string; lang?: string }) {
  return <div lang={lang} className={cn("site-prose", className)} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** A visible placeholder for content still to come (never invented facts). */
export function Pending({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-[16px] border-2 border-dashed border-blue px-5 py-4 font-bold text-blue" data-pending-content>
      {children}
    </p>
  );
}
