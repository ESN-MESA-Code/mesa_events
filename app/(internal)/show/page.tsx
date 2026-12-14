import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { appBaseUrl } from "@/lib/env";
import { publicSiteUrl } from "@/lib/site/config";
import { showAccess } from "@/lib/together/showAccess";
import { ShowPlayer } from "@/components/together/show/ShowPlayer";

export const metadata: Metadata = { title: "Show mode", robots: { index: false, follow: false } };

async function qr(url: string) {
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#1D1B3A", light: "#FFFFFF" } });
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// /show (appreciation M4): the projector slideshow, without app chrome.
// Open without login (PUBLIC_PATHS) – the page itself decides: a public
// audience needs a valid signed link (24 hours) and sees only public-audience
// data; members-only needs a signed-in member (else the login page).
export default async function ShowPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const access = await showAccess(sp);
  if (!access.ok) {
    if (access.reason === "signin") redirect(`/login?next=${encodeURIComponent(`/show?${access.query}`)}`);
    if (access.reason === "off") notFound();
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-[#16143A] p-8 text-center text-white" data-testid="show-expired">
        <h1 className="text-3xl font-bold">{access.reason === "expired" ? "This show link has expired." : "This show link does not work."}</h1>
        <p className="max-w-md text-[#DCD9EA]">Public show links work for 24 hours. A member can start a new one from Show mode in the app.</p>
        <Link href="/show/setup" className="rounded-2xl bg-[#EC008C] px-5 py-3 font-semibold text-white">
          Set up a new show
        </Link>
      </div>
    );
  }
  const raw = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string") raw.set(k, v);
  const [feedbackQr, eventsQr] = await Promise.all([qr(`${appBaseUrl()}/feedback`), qr(`${publicSiteUrl()}/events`)]);
  return (
    <ShowPlayer
      settings={access.settings}
      initial={access.data}
      dataQuery={raw.toString()}
      expiresAt={access.expiresAt}
      countryNames={access.countryNames}
      qr={{ feedback: feedbackQr, events: eventsQr, feedbackUrl: `${appBaseUrl()}/feedback`.replace(/^https?:\/\//, ""), eventsUrl: `${publicSiteUrl()}/events`.replace(/^https?:\/\//, "") }}
    />
  );
}
