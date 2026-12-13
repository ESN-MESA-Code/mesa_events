import type { Metadata } from "next";
import { ArrowLink, PageHero, SectionHeading } from "@/components/site/ui";
import { mailbox, MAILBOXES, SITE } from "@/content/site/site";
import { mapLink } from "@/lib/site/format";
import { pageMetadata } from "@/lib/site/metadata";
import { PHOTOS } from "@/content/site/photos";

export const revalidate = 900;

const description = `Visit ESN MESA's office at ${SITE.office.street} (${SITE.office.hours.toLowerCase()}) or write to us.`;

export const metadata: Metadata = pageMetadata({ title: "Contact", description, path: "/contact" });

// No contact form at launch (no spam handling). Mailboxes are shown as
// name[at]esnmesa.org, as on the current site.
export default function ContactPage() {
  return (
    <>
      <PageHero title="Contact" colour="blue" lead={<p>Come by our office, write to the right person, or find us on Instagram.</p>} photo={PHOTOS.office} />

      <div className="site-container site-grid gap-y-12 py-16 sm:py-20">
        <section aria-labelledby="office-title" className="col-span-4 flex flex-col gap-5 sm:col-span-8 lg:col-span-5">
          <SectionHeading id="office-title" eyebrow="Office" title="Visit us" accent="cyan" />
          <address className="flex flex-col gap-1 text-[18px] not-italic">
            <span className="font-black">{SITE.office.street}</span>
            <span>{SITE.office.city}</span>
            <span className="mt-2">{SITE.office.hours}</span>
            <span className="mt-2 text-[16px] text-quiet">{SITE.office.directions}</span>
          </address>
          <div className="flex flex-col">
            <ArrowLink href={mapLink(SITE.office.mapQuery)}>Open in OpenStreetMap</ArrowLink>
            <ArrowLink href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(SITE.office.mapQuery)}`}>Open in Google Maps</ArrowLink>
          </div>
          <div className="flex flex-col gap-1 text-[16px]">
            <h3 className="text-[17px] font-black">Postal address</h3>
            <p>
              {SITE.postal.map((l) => (
                <span key={l} className="block">
                  {l}
                </span>
              ))}
            </p>
          </div>
          <div className="flex flex-col gap-1 text-[16px]">
            <h3 className="text-[17px] font-black">Social</h3>
            <ArrowLink href={SITE.instagram.url}>Instagram {SITE.instagram.handle}</ArrowLink>
            <p className="text-quiet">Contact us to get the link to our Telegram group.</p>
          </div>
        </section>

        <section aria-labelledby="mailboxes-title" className="col-span-4 flex flex-col gap-5 sm:col-span-8 lg:col-span-6 lg:col-start-7">
          <SectionHeading id="mailboxes-title" eyebrow="Email" title="Who to write to" accent="cyan" />
          <table className="w-full text-left text-[16px] lg:text-[17px]">
            <caption className="sr-only">Position mailboxes of ESN MESA</caption>
            <thead>
              <tr className="border-b-2 border-blue">
                <th scope="col" className="py-2 pr-4 font-black">
                  Position
                </th>
                <th scope="col" className="py-2 font-black">
                  Email
                </th>
              </tr>
            </thead>
            <tbody>
              {MAILBOXES.map((m) => (
                <tr key={m.box} className="border-b border-line">
                  <th scope="row" className="py-3 pr-4 font-bold">
                    {m.role}
                  </th>
                  <td className="py-3 break-all">{mailbox(m.box)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {/* TODO(content): the footer and imprint use info@lmu-mesa.org, the team page info[at]esnmesa.org – which one stays? */}
          <p className="text-[15px] text-quiet">Replace [at] with @. Imprint and legal questions: {SITE.footerEmail}.</p>
        </section>
      </div>
    </>
  );
}
