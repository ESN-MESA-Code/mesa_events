import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Hero } from "@/components/site/Hero";
import { InstagramGlyph } from "@/components/site/InstagramGlyph";
import { EventCard } from "@/components/site/EventCard";
import { NoteCard } from "@/components/site/NoteCard";
import { NotesCarousel } from "@/components/site/NotesCarousel";
import { PartnersStrip } from "@/components/site/PartnersStrip";
import { SemesterNumbers } from "@/components/site/SemesterNumbers";
import { ArrowLink, ButtonLink, Prose, SectionHeading } from "@/components/site/ui";
import { HOME } from "@/content/site/pages";
import { LOCAL_PARTNERS } from "@/content/site/partners";
import { WELCOME_CLOSING_MD, WELCOME_MD } from "@/content/site/copy.generated";
import { getLatestNotes, getSemesterStats, getUpcomingEvents } from "@/lib/public-data";
import { markdownHtml, markdownSections } from "@/lib/site/markdown";
import { cn } from "@/lib/utils";
import { Gallery } from "@/components/site/Gallery";
import { ToneField } from "@/components/site/ToneField";
import { Photo } from "@/components/site/Photo";
import { GALLERY, PHOTOS, type SitePhoto, type SiteTone } from "@/content/site/photos";
import { SITE } from "@/content/site/site";
import { pageMetadata } from "@/lib/site/metadata";

export const revalidate = 600;

export const metadata: Metadata = pageMetadata({ title: "ESN MESA München – Erasmus Student Network Munich", absoluteTitle: true, description: HOME.hero.lead, path: "/" });

/** Fewer public notes than this: the "Made together" section stays hidden. */
const MIN_NOTES = 3;

// Placeholder colours that stand apart from the tile's own colour.
const TILE_PHOTOS: Record<string, { photo: SitePhoto; slot: SiteTone }> = {
  "/esncard": { photo: PHOTOS.esncard, slot: "magenta" },
  "/faq": { photo: PHOTOS.munich, slot: "blue" },
  "/get-involved": { photo: PHOTOS.getInvolved, slot: "orange" },
};

const TILE_TONES = {
  orange: "bg-orange text-ink",
  green: "bg-green text-ink",
  blue: "bg-cyan text-ink",
} as const;

export default async function HomePage() {
  const [events, notes, stats] = await Promise.all([getUpcomingEvents(4), getLatestNotes(9), getSemesterStats()]);
  const welcome = markdownSections(WELCOME_MD).filter((s) => /^What is ESN/.test(s.title));

  return (
    <>
      <Hero
        title={HOME.hero.title}
        lead={HOME.hero.lead}
        actions={
          <>
            <ButtonLink href={HOME.hero.primary.href}>{HOME.hero.primary.label}</ButtonLink>
            <ButtonLink href={HOME.hero.secondary.href} variant="outline-light">
              {HOME.hero.secondary.label}
            </ButtonLink>
          </>
        }
        footer={
          <a href={SITE.instagram.url} target="_blank" rel="noopener" className="group inline-flex min-h-11 items-center gap-3 self-start border-t border-paper/30 pt-5 text-[18px] text-paper" data-testid="hero-instagram">
            <InstagramGlyph className="size-8 shrink-0" />
            <span>
              <span className="font-black group-hover:underline group-hover:underline-offset-4">{SITE.instagram.handle}</span>
              <span className="block text-[16px] text-paper/90">{HOME.instagram.hero}</span>
            </span>
            <span className="sr-only"> (Instagram, opens in a new tab)</span>
          </a>
        }
      />

      {/* Events – cyan */}
      <section aria-labelledby="events-title" className="py-16 sm:py-20 lg:py-24">
        <div className="site-container flex flex-col gap-8 lg:gap-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading id="events-title" eyebrow={HOME.events.eyebrow} title={HOME.events.title} accent="cyan" />
            <ArrowLink href="/events" className="text-[18px]">
              {HOME.events.all}
            </ArrowLink>
          </div>
          {events.length ? (
            <ul className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-x-5 sm:gap-y-9 sm:overflow-visible sm:scroll-px-0 sm:px-0 lg:grid-cols-4">
              {events.map((e) => (
                <li key={e.id} className="w-[85%] shrink-0 snap-start sm:w-auto">
                  <EventCard event={e} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="max-w-[52ch] rounded-[20px] bg-mist p-6 text-[18px]">{HOME.events.empty}</p>
          )}
        </div>
      </section>

      {/* Life at ESN MESA – photos lead */}
      <section aria-labelledby="life-title" className="pb-16 sm:pb-20 lg:pb-24">
        <div className="site-container flex flex-col gap-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading id="life-title" eyebrow={HOME.life.eyebrow} title={HOME.life.title} accent="magenta" />
            <ArrowLink href={SITE.instagram.url} className="text-[18px]">
              {HOME.life.more}
            </ArrowLink>
          </div>
          <Gallery photos={GALLERY} />
          {/* Instagram is where we advertise our events: a flat magenta panel right under the photos. */}
          <div className="flex flex-col gap-6 rounded-[24px] bg-magenta p-7 sm:p-10 lg:flex-row lg:items-center lg:justify-between lg:gap-10" data-testid="instagram-panel">
            <div className="flex items-start gap-5">
              <InstagramGlyph className="size-14 shrink-0 text-paper sm:size-20" />
              <div className="flex flex-col gap-2">
                <p className="display text-[34px] leading-none text-paper sm:text-[52px]">{SITE.instagram.handle}</p>
                <h3 className="text-[19px] font-black text-paper">{HOME.instagram.title}</h3>
                <p className="max-w-[48ch] text-[17px] text-ink">{HOME.instagram.text}</p>
              </div>
            </div>
            <ButtonLink href={SITE.instagram.url} variant="light" className="shrink-0 self-start lg:self-center">
              {HOME.instagram.cta} {SITE.instagram.handle} <span aria-hidden="true">↗</span>
            </ButtonLink>
          </div>
        </div>
      </section>

      {/* New in Munich? – a tile per path */}
      <section aria-labelledby="new-title" className="pb-16 sm:pb-20 lg:pb-24">
        <div className="site-container flex flex-col gap-8">
          <h2 id="new-title" className="display text-[32px] leading-tight text-blue sm:text-[40px]">
            {HOME.newHere.title}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-3 sm:gap-6">
            {HOME.newHere.tiles.map((t) => (
              <li key={t.href}>
                <Link href={t.href} className={cn("group flex h-full flex-col overflow-hidden rounded-[24px]", TILE_TONES[t.tone])}>
                  <span className="block overflow-hidden">
                    <Photo photo={TILE_PHOTOS[t.href]!.photo} slotTone={TILE_PHOTOS[t.href]!.slot} sizes="(min-width: 1024px) 400px, (min-width: 640px) 33vw, 100vw" className="aspect-[3/2] w-full transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transform-none" />
                  </span>
                  <span className="flex flex-1 flex-col gap-3 p-7 lg:p-8">
                    <span className="display text-[28px] leading-tight lg:text-[32px]">{t.title}</span>
                    <span className="text-[17px] leading-normal lg:text-[18px]">{t.text}</span>
                    <span className="mt-auto pt-2 text-[17px] font-black group-hover:underline group-hover:underline-offset-4">
                      {t.cta} <span aria-hidden="true">→</span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Hello and welcome – from the current site */}
      <section aria-labelledby="welcome-title" className="border-t border-line py-16 sm:py-20">
        <div className="site-container site-grid gap-y-8">
          <div className="col-span-4 flex flex-col gap-6 sm:col-span-8 lg:col-span-4">
            <h2 id="welcome-title" className="display text-[32px] leading-tight text-blue sm:text-[40px]">
              Hello and welcome to Munich!
            </h2>
            <Photo photo={PHOTOS.about} sizes="(min-width: 1024px) 380px, 100vw" className="aspect-[4/5] w-full rounded-[24px] sm:aspect-[16/9] lg:aspect-[4/5]" />
          </div>
          <div className="col-span-4 grid content-start gap-8 sm:col-span-8 sm:grid-cols-2 lg:col-span-8">
            {/* The official section logo, unchanged, in colour on white (VIM); the header carries the pretzel. */}
            <Image src="/esn-mesa-logo.png" alt="ESN MESA München – Erasmus Student Network" width={600} height={334} className="-ml-3 h-24 w-auto sm:col-span-2 sm:h-28" />
            {welcome.map((s) => (
              <div key={s.title} className="flex flex-col gap-3">
                <h3 className="text-[20px] font-black text-ink">{s.title}</h3>
                <Prose html={markdownHtml(s.body)} />
              </div>
            ))}
            <div className="flex flex-col gap-3 sm:col-span-2">
              <Prose html={markdownHtml(WELCOME_CLOSING_MD)} />
              <ArrowLink href="/about">More about us</ArrowLink>
            </div>
          </div>
        </div>
      </section>

      {/* Made together – the magenta band; only with enough public notes */}
      {notes.length >= MIN_NOTES && (
        <ToneField aria-labelledby="together-title" tone="magenta" fill className="py-16 sm:py-20 lg:py-24">
          <div className="site-container flex flex-col gap-10">
            <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
              <SectionHeading id="together-title" eyebrow={HOME.together.eyebrow} title={HOME.together.title} accent="magenta" className="max-w-[720px]" />
              {stats && <SemesterNumbers stats={stats} compact />}
            </div>
            <NotesCarousel label="Notes to our volunteers">
              {notes.map((n) => (
                <NoteCard key={n.id} note={n} />
              ))}
            </NotesCarousel>
            <ArrowLink href="/together" className="text-[19px]">
              {HOME.together.link}
            </ArrowLink>
          </div>
        </ToneField>
      )}

      <PartnersStrip partners={LOCAL_PARTNERS} eyebrow={HOME.partners.eyebrow} empty={HOME.partners.empty} become={HOME.partners.become} />
    </>
  );
}
