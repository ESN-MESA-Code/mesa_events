// Small building blocks of the public website.
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { SitePhoto, SiteTone } from "@/content/site/photos";
import { TINT } from "@/lib/site/bright";
import { GlowField } from "./GlowField";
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
 * Page top for the inner pages: the headline on a glow in the page's ESN
 * colour and, with `photo`, the photo large beside it (below it on phones) –
 * the same arrangement as the homepage and the event pages.
 */
export function PageHero({ title, lead, colour = "blue", eyebrow, photo, compact = false, children }: { title: string; lead?: ReactNode; colour?: SiteTone; eyebrow?: string; photo?: SitePhoto; /** Less height: what follows is what people came for. */ compact?: boolean; children?: ReactNode }) {
  const t = TINT[colour];
  return (
    <GlowField as="header" tone={colour}>
      <div className={cn("site-container grid items-center gap-10", compact ? "pb-6 pt-8 sm:pt-10 lg:gap-6 lg:pb-4 lg:pt-6" : "pb-10 pt-10 sm:pb-14 sm:pt-14 lg:gap-14 lg:pb-16", photo && "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]")}>
        <div className={cn("flex min-w-0 flex-col gap-5", compact && "lg:gap-3")}>
          {eyebrow && (
            <p className="eyebrow" style={{ color: t.strong }}>
              {eyebrow}
            </p>
          )}
          <h1 className={cn("display text-[44px] leading-[1.02] text-blue [overflow-wrap:anywhere] sm:text-[60px]", photo ? "lg:text-[52px] xl:text-[56px]" : compact ? "max-w-[18ch] lg:text-[44px]" : "max-w-[18ch] lg:text-[60px]")}>{title}</h1>
          <span aria-hidden="true" className={cn("h-2 w-20 rounded-full", compact && "lg:hidden")} style={{ background: t.glow }} />
          {lead && <div className={cn("max-w-[56ch] text-[19px] leading-normal text-ink", compact ? "lg:max-w-[90ch] lg:text-[17px]" : "lg:text-[21px]")}>{lead}</div>}
          {children}
        </div>
        {photo && <Photo photo={photo} priority sizes="(min-width: 1024px) 50vw, 100vw" className="aspect-[4/3] w-full rounded-[28px] shadow-[0_24px_60px_rgba(46,49,146,.2)]" />}
      </div>
    </GlowField>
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
