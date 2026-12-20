import type { Metadata } from "next";
import { PageHero, Prose } from "@/components/site/ui";
import { FAQ } from "@/content/site/faq";
import { PHOTOS } from "@/content/site/photos";
import { markdownHtml } from "@/lib/site/markdown";
import { pageMetadata } from "@/lib/site/metadata";

export const revalidate = 900;

const description = "Questions international students ask us: the ESNcard, housing, getting around Munich, joining our events and useful links.";

export const metadata: Metadata = pageMetadata({ title: "FAQ for incomings", description, path: "/faq" });

export default function FaqPage() {
  return (
    <>
      <PageHero title="FAQ for incomings" colour="blue" lead={<p>{description}</p>} photo={PHOTOS.munich}>
        <nav aria-label="FAQ topics" className="mt-2">
          <ul className="flex flex-wrap gap-2">
            {FAQ.map((g) => (
              <li key={g.id}>
                <a href={`#${g.id}`} className="inline-flex min-h-11 items-center rounded-full bg-paper px-5 text-[17px] font-bold text-blue ring-1 ring-line transition-colors hover:bg-blue hover:text-paper">
                  {g.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </PageHero>

      <div className="site-container flex flex-col gap-14 py-16 sm:py-20">
        {FAQ.map((g) => (
          <section key={g.id} id={g.id} aria-labelledby={`${g.id}-title`} className="flex scroll-mt-28 flex-col gap-4">
            <h2 id={`${g.id}-title`} className="display text-[28px] leading-tight text-blue sm:text-[36px]">
              {g.title}
            </h2>
            <div className="flex flex-col gap-3">
              {g.items.map((item) => (
                <details key={item.question} className="group rounded-[20px] bg-mist" open={g.items.length === 1}>
                  <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 px-6 py-3 text-[18px] font-black lg:text-[20px] [&::-webkit-details-marker]:hidden">
                    {item.question}
                    <span aria-hidden="true" className="text-3xl leading-none text-blue transition-[rotate] group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <Prose html={markdownHtml(item.answer, { minHeading: 3 })} className="px-6 pb-6 text-[17px]" />
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
