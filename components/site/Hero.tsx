import type { ReactNode } from "react";
import { PHOTOS } from "@/content/site/photos";
import { Photo } from "./Photo";
import { GlowField } from "./GlowField";

/**
 * The homepage hero: the headline beside a large photo in its
 * real colours (public/site/photos/hero.jpg), with half of the pretzel cut by the
 * viewport's right edge, turning a few degrees on scroll. Phones: the photo
 * below the headline. The photo is the page's LCP element: the only one
 * preloaded.
 */
export function Hero({ title, lead, actions }: { title: string; lead: string; actions: ReactNode }) {
  return (
    <GlowField aria-labelledby="hero-title" tone="cyan">
      {/* The pretzel: exactly half visible – its centre sits on the right edge. Wide screens only. */}
      {/* eslint-disable-next-line @next/next/no-img-element -- the file is used unchanged */}
      <img
        src="/pretzel.svg"
        alt=""
        aria-hidden="true"
        width={2200}
        height={1823}
        className="hero-star pointer-events-none absolute right-0 hidden lg:block top-[1%] -z-10 w-[min(46vw,620px)] translate-x-1/2"
      />
      <div className="mx-auto grid w-full max-w-[1480px] items-center gap-10 px-5 pb-12 pt-10 sm:px-8 sm:pb-16 lg:min-h-[calc(100svh-190px)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-12 lg:py-14 xl:px-14">
        <div className="relative flex flex-col gap-6">
          <h1 id="hero-title" className="display text-[46px] leading-[1] text-blue sm:text-[64px] lg:text-[72px] xl:text-[88px]">
            {title}
          </h1>
          <p className="max-w-[36ch] text-[20px] leading-normal lg:text-[23px]">{lead}</p>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">{actions}</div>
        </div>
        <Photo photo={PHOTOS.hero} slotTone="cyan" sizes="(min-width: 1024px) 50vw, 100vw" priority className="aspect-[4/3] w-full rounded-[32px] shadow-[0_30px_80px_rgba(46,49,146,.25)] lg:aspect-auto lg:h-[min(68svh,640px)]" />
      </div>
    </GlowField>
  );
}
