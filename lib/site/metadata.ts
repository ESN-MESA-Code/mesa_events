import type { Metadata } from "next";

// Metadata of a website page: title, description, canonical address, Open
// Graph and Twitter tags with the site's default preview image (a page's own
// opengraph-image file, like the event pages', takes precedence).

const SITE_NAME = "ESN MESA München";
export const DEFAULT_OG_IMAGE = { url: "/site/og.png", width: 1200, height: 630, alt: "ESN MESA München – Erasmus Student Network Munich" };

export function pageMetadata({ title, description, path, index = true, absoluteTitle }: { title: string; description: string; path: string; index?: boolean; absoluteTitle?: boolean }): Metadata {
  const full = absoluteTitle ? title : `${title} – ${SITE_NAME}`;
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    ...(index ? {} : { robots: { index: false, follow: true } }),
    openGraph: { type: "website", siteName: SITE_NAME, locale: "en_GB", title: full, description, url: path, images: [DEFAULT_OG_IMAGE] },
    twitter: { card: "summary_large_image", title: full, description, images: [DEFAULT_OG_IMAGE.url] },
  };
}
