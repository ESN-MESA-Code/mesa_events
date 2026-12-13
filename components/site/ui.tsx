// Small building blocks of the public website.
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { SitePhoto } from "@/content/site/photos";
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
      <As id={id} className={cn("display text-balance leading-[1.05]", As === "h1" ? "text-[40px] sm:text-[56px] lg:text-[72px]" : "text-[32px] sm:text-[40px] lg:text-[52px]", tone === "light" ? "text-paper" : "text-blue")}>
        {title}
      </As>
      {children}
    </div>
  );
}

/**
 * Page top for the inner pages: a colour field with the page title and, with
 * `photo`, a photo banner (VIM colour overlay in the photo's colour) pulled
 * up into the field – the page leads with imagery.
 */
export function PageHero({ title, lead, colour = "blue", eyebrow, photo, children }: { title: string; lead?: ReactNode; colour?: "blue" | "cyan" | "magenta" | "green" | "orange"; eyebrow?: string; photo?: SitePhoto; children?: ReactNode }) {
  // White text only on dark blue and magenta (the title is bold and large there).
  const light = colour === "blue" || colour === "magenta";
  const bg = { blue: "bg-blue", cyan: "bg-cyan", magenta: "bg-magenta", green: "bg-green", orange: "bg-orange" }[colour];
  return (
    <>
      <header className={cn(bg, light ? "text-paper" : "text-ink")}>
        <div className={cn("site-container flex flex-col gap-5 pt-12 sm:pt-16 lg:pt-20", photo ? "pb-28 sm:pb-36 lg:pb-44" : "pb-14 sm:pb-20 lg:pb-24")}>
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h1 className="display max-w-[18ch] text-[44px] leading-[1.02] sm:text-[60px] lg:text-[80px]">{title}</h1>
          {/* Lead text on magenta: bold and ≥ 19 px for contrast. */}
          {lead && <div className={cn("max-w-[60ch] text-[19px] leading-normal lg:text-[21px]", colour === "magenta" && "font-bold")}>{lead}</div>}
          {children}
        </div>
      </header>
      {photo && (
        <div className="site-container relative -mt-20 sm:-mt-28 lg:-mt-36">
          <Photo photo={photo} overlay slotTone={photo.tone === colour ? (colour === "blue" ? "cyan" : "blue") : undefined} sizes="(min-width: 1360px) 1200px, (min-width: 1024px) calc(100vw - 160px), (min-width: 640px) calc(100vw - 64px), calc(100vw - 40px)" className="aspect-[4/3] w-full rounded-[24px] sm:aspect-[21/9]" />
        </div>
      )}
    </>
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
