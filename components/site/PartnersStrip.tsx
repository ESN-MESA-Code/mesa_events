import Image from "next/image";
import type { Partner } from "@/content/site/partners";
import { ArrowLink } from "./ui";

/**
 * Partners as a strip: logos in greyscale that turn to colour on hover. No
 * logo files yet (content/site/partners.ts), so names stand in as text
 * logotypes. Empty: a "Become a partner" line instead.
 */
export function PartnersStrip({ partners, eyebrow, empty, become }: { partners: Partner[]; eyebrow: string; empty: string; become: string }) {
  return (
    <section aria-labelledby="partners-title" className="site-container py-16 lg:py-20">
      <h2 id="partners-title" className="eyebrow mb-6 text-quiet">
        {eyebrow}
      </h2>
      {partners.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {partners.map((p) => (
            <li key={p.name}>
              <a
                href={p.url}
                target="_blank"
                rel="noopener"
                className="partner-mark flex h-20 items-center justify-center rounded-[16px] bg-mist px-3 text-center text-[15px] font-black uppercase leading-tight tracking-[0.04em] text-blue hover:bg-cyan hover:text-ink"
              >
                {p.logo ? <Image src={p.logo} alt={p.name} width={160} height={64} className="max-h-12 w-auto object-contain" /> : p.name}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-6 flex flex-wrap items-center gap-x-3 text-[17px]">
        {empty} <ArrowLink href="/esncard#become-a-partner">{become}</ArrowLink>
      </p>
    </section>
  );
}
