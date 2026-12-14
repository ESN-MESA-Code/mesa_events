import type { Metadata, Viewport } from "next";
import "./site.css";
import { lato, siteDisplay, DISPLAY_WEIGHT } from "@/components/fonts/site";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { PreviewLinks } from "@/components/site/PreviewLinks";
import { SITE } from "@/content/site/site";
import { appUrl, publicSiteUrl } from "@/lib/site/config";

// Root layout of the public website (app/(public)/site/…, answered on the
// public host, docs/website/DEPLOY.md). Unlike the internal app's root layout
// it reads no request data, so every page is statically generated and
// revalidated (ISR); see lib/securityHeaders.ts for its CSP.

export const metadata: Metadata = {
  metadataBase: new URL(publicSiteUrl()),
  title: { default: `${SITE.name} – Erasmus Student Network Munich`, template: `%s – ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  openGraph: { type: "website", siteName: SITE.name, locale: "en_GB" },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false, address: false, email: false },
};

export const viewport: Viewport = {
  themeColor: "#FFFFFF",
  colorScheme: "light",
};

export default function PublicRootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${lato.variable} ${siteDisplay.variable}`} style={{ ["--site-display-weight" as string]: DISPLAY_WEIGHT }}>
      <body className="flex min-h-screen flex-col antialiased">
        <SiteHeader />
        <main id="main" tabIndex={-1} className="flex-1 outline-none">
          {children}
        </main>
        <SiteFooter appUrl={appUrl()} />
        <PreviewLinks />
      </body>
    </html>
  );
}
