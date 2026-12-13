import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { EXTERNAL_LINKS, FOOTER_PAGES, NAV, SITE, SUPPORTED_BY } from "@/content/site/site";
import { mapLink } from "@/lib/site/format";

// Dark Blue footer: white logo, office, the website's pages, the app's
// Feedback and Members login, ESN links, "Supported by". Phones: the link
// groups are accordions (works without JavaScript); 2 columns from 640 px,
// 4 from 1024 px.
export function SiteFooter({ appUrl }: { appUrl: string }) {
  const groups: { title: string; content: ReactNode }[] = [
    {
      title: "Visit us",
      content: (
        <address className="not-italic flex flex-col gap-1.5 text-[16px] leading-relaxed">
          <span>{SITE.office.street}</span>
          <span>{SITE.office.city}</span>
          <span>{SITE.office.hours}</span>
          <a href={mapLink(SITE.office.mapQuery)} target="_blank" rel="noopener" className="mt-1 inline-flex min-h-11 items-center font-bold underline underline-offset-4">
            Open in OpenStreetMap<span className="sr-only"> (opens in a new tab)</span>
          </a>
          <a href={`mailto:${SITE.footerEmail}`} className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">
            {SITE.footerEmail}
          </a>
        </address>
      ),
    },
    {
      title: "Explore",
      content: (
        <FooterList
          links={[
            ...NAV.map((n) => ({ href: n.href, label: n.label })),
            ...FOOTER_PAGES.filter((p) => p.href === "/faq").map((p) => ({ href: p.href, label: p.label })),
          ]}
        />
      ),
    },
    {
      title: "Members & feedback",
      content: (
        <FooterList
          links={[
            { href: `${appUrl}/feedback`, label: "Event feedback", app: true },
            { href: `${appUrl}/login`, label: "Members login", app: true },
            ...FOOTER_PAGES.filter((p) => p.href !== "/faq").map((p) => ({ href: p.href, label: p.label })),
          ]}
        />
      ),
    },
    {
      title: "ESN",
      content: <FooterList links={[...EXTERNAL_LINKS.map((l) => ({ href: l.href, label: l.label })), { href: SITE.instagram.url, label: `Instagram ${SITE.instagram.handle}` }]} />,
    },
  ];

  return (
    <footer className="bg-blue text-paper" aria-labelledby="footer-title">
      <h2 id="footer-title" className="sr-only">
        About this site
      </h2>
      <div className="site-container pb-10 pt-14 lg:pt-20">
        <div className="flex flex-col gap-10 lg:flex-row lg:gap-16">
          <div className="flex shrink-0 flex-col gap-4 lg:w-64">
            <Image src="/esn-mesa-logo-white.png" alt="ESN MESA München – Erasmus Student Network" width={600} height={334} className="h-20 w-auto self-start" />
            <p className="text-[15px] leading-relaxed">{SITE.longName}</p>
          </div>

          {/* Phones: accordions */}
          <div className="sm:hidden">
            {groups.map((g, i) => (
              <details key={g.title} className={`footer-group border-t border-paper/30 ${i === groups.length - 1 ? "border-b" : ""}`}>
                <summary className="flex min-h-14 cursor-pointer items-center justify-between text-[18px] font-bold">
                  {g.title}
                  <span aria-hidden="true" className="footer-plus text-2xl leading-none transition-[rotate] duration-200">
                    +
                  </span>
                </summary>
                <div className="pb-5">{g.content}</div>
              </details>
            ))}
          </div>

          {/* From 640 px: open columns */}
          <div className="hidden flex-1 gap-x-10 gap-y-10 sm:grid sm:grid-cols-2 lg:grid-cols-4">
            {groups.map((g) => (
              <section key={g.title} aria-label={g.title} className="flex flex-col gap-3">
                <h3 className="text-[17px] font-black">{g.title}</h3>
                {g.content}
              </section>
            ))}
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-4 border-t border-paper/30 pt-6 text-[15px] sm:flex-row sm:items-center sm:justify-between">
          <p>
            Supported by{" "}
            <a href={SUPPORTED_BY.href} target="_blank" rel="noopener" className="font-bold underline underline-offset-4">
              {SUPPORTED_BY.label}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </p>
          <p className="flex flex-wrap gap-x-5 gap-y-1">
            <Link href="/impressum" className="inline-flex min-h-11 items-center underline underline-offset-4">
              Impressum
            </Link>
            <Link href="/datenschutz" className="inline-flex min-h-11 items-center underline underline-offset-4">
              Datenschutz
            </Link>
          </p>
        </div>
      </div>
    </footer>
  );
}

function FooterList({ links }: { links: { href: string; label: string; app?: boolean }[] }) {
  return (
    <ul className="flex flex-col">
      {links.map((l) => {
        const external = /^https?:\/\//.test(l.href);
        return (
          <li key={l.href + l.label}>
            {external ? (
              <a href={l.href} {...(l.app ? {} : { target: "_blank", rel: "noopener" })} className="inline-flex min-h-11 items-center text-[16px] hover:underline hover:underline-offset-4">
                {l.label}
                {!l.app && <span className="sr-only"> (opens in a new tab)</span>}
              </a>
            ) : (
              <Link href={l.href} className="inline-flex min-h-11 items-center text-[16px] hover:underline hover:underline-offset-4">
                {l.label}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
