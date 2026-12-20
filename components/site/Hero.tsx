import type { ReactNode } from "react";
import { PHOTOS } from "@/content/site/photos";
import { Photo } from "./Photo";

/**
 * The homepage hero (round 2026-12-19): the photo full-bleed in its real
 * colours (public/site/photos/hero.jpg) on the right three fifths, the
 * headline in white on a flat Dark Blue field on the left (VIM: white text
 * only on Dark Blue; flat colour fields; nothing of the photo hidden behind
 * text). No half pretzel
 * here any more: the header carries the pretzel (round 2026-12-19). Phones: the photo, then the
 * panel full width below it. The photo is the page's LCP element: the only
 * one preloaded. Without the file the photo area is a flat cyan field.
 */
export function Hero({ title, lead, actions, footer }: { title: string; lead: string; actions: ReactNode; /** a line under the buttons (the Instagram link) */ footer?: ReactNode }) {
  return (
    <section aria-labelledby="hero-title" className="relative isolate overflow-hidden lg:bg-blue">
      <Photo photo={PHOTOS.hero} slotTone="cyan" sizes="100vw" priority className="h-[46svh] min-h-[280px] w-full sm:h-[56svh] lg:absolute lg:inset-y-0 lg:left-[40%] lg:right-0 lg:h-full lg:w-auto" />
      <div className="relative lg:flex lg:min-h-[min(74svh,680px)] lg:items-center">
        <div className="site-container">
          <div className="-mx-5 flex flex-col gap-6 bg-blue px-5 py-9 text-paper sm:-mx-8 sm:px-8 sm:py-11 lg:mx-0 lg:max-w-[min(34vw,500px)] lg:bg-transparent lg:px-0 lg:py-16">
            <h1 id="hero-title" className="display text-[44px] leading-[1] text-paper sm:text-[60px] lg:text-[64px]">
              {title}
            </h1>
            <p className="max-w-[38ch] text-[19px] leading-normal text-paper lg:text-[20px]">{lead}</p>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">{actions}</div>
            {footer}
          </div>
        </div>
      </div>
    </section>
  );
}
