import type { Metadata } from "next";
import Image from "next/image";
import { ArrowLink, ButtonLink, PageHero, Prose, SectionHeading } from "@/components/site/ui";
import { ToneField } from "@/components/site/ToneField";
import { BECOME_PARTNER_MD } from "@/content/site/copy.generated";
import { LOCAL_PARTNERS, NATIONAL_PARTNERS, type Partner } from "@/content/site/partners";
import { mailbox } from "@/content/site/site";
import { markdownHtml } from "@/lib/site/markdown";
import { pageMetadata } from "@/lib/site/metadata";

export const revalidate = 900;

const description = "Discounts for ESNcard holders from our local partners in Munich and ESN Germany's national partners – and how your company can become a partner.";

export const metadata: Metadata = pageMetadata({ title: "Partners", description, path: "/partners" });

/**
 * /partners (round 2026-12-19): the partners and "Become a partner!" have
 * their own page; they were the second half of /esncard. Two readers: students
 * looking for deals (the lists first) and companies (the band below).
 */
export default function PartnersPage() {
  return (
    <>
      <PageHero title="Our partners" colour="magenta" eyebrow="With your ESNcard" lead={<p>Discounts for ESNcard holders – from our local partners in Munich and ESN Germany&apos;s national partners.</p>}>
        <div className="flex flex-wrap gap-x-6">
          <ArrowLink href="/esncard">Get your ESNcard</ArrowLink>
          <ArrowLink href="#become-a-partner">Become a partner</ArrowLink>
        </div>
      </PageHero>

      <div className="site-container flex flex-col gap-14 pb-16 pt-6 sm:pb-20">
        <PartnerList id="local" title="Local partners in Munich" partners={LOCAL_PARTNERS} />
        <PartnerList id="national" title="National partners (ESN Germany)" partners={NATIONAL_PARTNERS} />
        <p className="text-[17px]">
          More national partners on the{" "}
          <a href="https://esn-germany.de/for-partners" target="_blank" rel="noopener" className="font-bold text-blue underline underline-offset-4">
            ESN Germany partner site<span className="sr-only"> (opens in a new tab)</span>
          </a>
          , international ones on{" "}
          <a href="https://esncard.org/" target="_blank" rel="noopener" className="font-bold text-blue underline underline-offset-4">
            ESNcard.org<span className="sr-only"> (opens in a new tab)</span>
          </a>
          .
        </p>
      </div>

      <ToneField id="become-a-partner" aria-labelledby="become-a-partner-title" tone="magenta" fill className="scroll-mt-28 py-16 sm:py-20">
        <div className="site-container flex flex-col gap-8">
          <SectionHeading id="become-a-partner-title" eyebrow="For companies" title="Become a partner!" accent="magenta" />
          <Prose html={markdownHtml(BECOME_PARTNER_MD)} />
          <div className="flex flex-col gap-3 rounded-[20px] bg-paper p-6 text-[18px] sm:flex-row sm:items-center sm:gap-6">
            <p>
              Write to our Partnership Manager: <strong>{mailbox("partnership")}</strong>
            </p>
            <ButtonLink href="/contact" variant="outline-dark">
              All contacts
            </ButtonLink>
          </div>
        </div>
      </ToneField>
    </>
  );
}

function PartnerList({ id, title, partners }: { id: string; title: string; partners: Partner[] }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="flex scroll-mt-28 flex-col gap-5">
      <h2 id={`${id}-title`} className="display text-[28px] leading-tight text-blue sm:text-[32px]">
        {title}
      </h2>
      <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {partners.map((p) => (
          <li key={p.name} className="flex flex-col gap-2 border-t-2 border-line py-5">
            {p.logo && <Image src={p.logo} alt="" width={240} height={96} className="mb-2 h-16 w-auto max-w-[220px] self-start object-contain object-left" />}
            <span className="text-[19px] font-black uppercase tracking-[0.03em] text-ink">{p.name}</span>
            {p.deal && <p className="whitespace-pre-line text-[16px] leading-relaxed">{p.deal}</p>}
            <ArrowLink href={p.url} className="text-[16px]">
              Website
            </ArrowLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
