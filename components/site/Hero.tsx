import type { ReactNode } from "react";
import { PHOTOS } from "@/content/site/photos";
import { Photo } from "./Photo";

/**
 * The homepage hero: a full-bleed photo (public/site/photos/hero.jpg) under
 * one ESN colour – the VIM's colour overlay as a CSS blend, desaturated photo
 * multiplied onto Dark Blue – white headline, and the half star cut by the
 * viewport's right edge, turning a few degrees on scroll. The photo is the
 * page's LCP element: the only one preloaded.
 */
export function Hero({ title, lead, actions }: { title: string; lead: string; actions: ReactNode }) {
  return (
    <section aria-labelledby="hero-title" className="relative isolate flex min-h-[80svh] items-end overflow-hidden bg-blue text-paper sm:min-h-[70svh] lg:min-h-[80svh]">
      <Photo photo={PHOTOS.hero} sizes="100vw" priority overlay slotIcon={false} className="!absolute inset-0 -z-10" />
      {/* The star: exactly half visible – its centre sits on the right edge. Once per page. */}
      {/* eslint-disable-next-line @next/next/no-img-element -- the star file is used unchanged */}
      <img
        src="/pretzel.svg"
        alt=""
        aria-hidden="true"
        width={2200}
        height={1823}
        className="hero-star pointer-events-none absolute right-0 top-[3%] w-[min(48vw,560px)] translate-x-1/2 sm:top-[6%] sm:w-[min(56vw,560px)] lg:bottom-[8%] lg:top-auto"
      />
      <div className="site-container relative pb-12 pt-24 sm:pb-16 lg:pb-24">
        <div className="flex max-w-[900px] flex-col gap-6 lg:pr-[220px]">
          <h1 id="hero-title" className="display text-[44px] leading-[1.02] sm:text-[56px] lg:text-[84px] xl:text-[96px]">
            {title}
          </h1>
          <p className="max-w-[36ch] text-[19px] leading-normal lg:text-[22px]">{lead}</p>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">{actions}</div>
        </div>
      </div>
    </section>
  );
}
