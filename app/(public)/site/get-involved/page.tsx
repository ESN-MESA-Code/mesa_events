import type { Metadata } from "next";
import { ArrowLink, ButtonLink, PageHero, Prose, SectionHeading } from "@/components/site/ui";
import { ToneField } from "@/components/site/ToneField";
import { GET_INVOLVED, WHY_JOIN } from "@/content/site/pages";
import { WHY_JOIN_TITLE } from "@/content/site/copy.generated";
import { markdownHtml } from "@/lib/site/markdown";
import { pageMetadata } from "@/lib/site/metadata";
import { PHOTOS } from "@/content/site/photos";

export const revalidate = 900;

const description = "Become a volunteer at ESN MESA: make friends from all over the world, discover Munich and Bavaria, and organise events for international students.";

export const metadata: Metadata = pageMetadata({ title: "Get involved", description, path: "/get-involved" });

export default function GetInvolvedPage() {
  return (
    <>
      <PageHero title={GET_INVOLVED.title} colour="green" lead={<p>{GET_INVOLVED.lead}</p>} photo={PHOTOS.getInvolved}>
        <div className="mt-2">
          <ButtonLink href="#join">
            How to join
          </ButtonLink>
        </div>
      </PageHero>

      <section aria-labelledby="why-title" className="site-container flex flex-col gap-10 py-16 sm:py-20">
        <SectionHeading id="why-title" eyebrow="For members" title={WHY_JOIN_TITLE} accent="green" />
        <ol className="grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {WHY_JOIN.map((r, i) => (
            <li key={r.title} className="flex flex-col gap-3 border-t-4 border-green pt-5">
              <span aria-hidden="true" className="display text-[44px] leading-none text-green">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="text-[21px] font-black leading-tight">{r.title}</h3>
              <Prose html={markdownHtml(r.body)} className="text-[16px] lg:text-[17px]" />
            </li>
          ))}
        </ol>
      </section>

      <ToneField id="join" aria-labelledby="join-title" tone="green" fill className="scroll-mt-20 py-16 sm:py-24">
        <div className="site-container flex flex-col gap-5">
          <h2 id="join-title" className="display text-[32px] leading-tight text-blue sm:text-[44px]">
            {GET_INVOLVED.apply.title}
          </h2>
          <p className="max-w-[60ch] text-[19px] leading-relaxed">{GET_INVOLVED.apply.text}</p>
          {/* TODO(content): application button once it is decided where applications go (form in the app or an external form). */}
          <ArrowLink href="/contact" className="text-[18px]">
            All contacts
          </ArrowLink>
        </div>
      </ToneField>

      <section aria-labelledby="abroad-title" className="site-container flex flex-col gap-4 py-16 sm:py-20">
        <h2 id="abroad-title" className="display text-[28px] leading-tight text-blue sm:text-[32px]">
          {GET_INVOLVED.abroad.title}
        </h2>
        <p className="max-w-[60ch] text-[17px] lg:text-[18px]">{GET_INVOLVED.abroad.text}</p>
        <ArrowLink href={GET_INVOLVED.abroad.ola.href}>{GET_INVOLVED.abroad.ola.label}</ArrowLink>
        <ArrowLink href="https://learning-agreement.eu/">Learning-Agreement.eu</ArrowLink>
      </section>
    </>
  );
}
