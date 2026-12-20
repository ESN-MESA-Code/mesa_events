import Link from "next/link";
import { NAV } from "@/content/site/site";
import { MobileMenu, NavLinks } from "./SiteNav";
import { SiteBrand } from "./SiteBrand";

// White header: the pretzel with "ESN MESA" (SiteBrand; the official section
// logo is in the footer) and the sections, Events first. No separate "See
// events" button: it repeated the Events link (round 2026-12-19). Compact once
// the page scrolls (CSS, site.css). Phones and tablets: mark + menu button.
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper text-blue">
      <a
        href="#main"
        className="absolute left-4 top-2 z-50 -translate-y-24 rounded-full bg-blue px-5 py-3 font-black text-paper focus-visible:translate-y-0"
      >
        Skip to content
      </a>
      <div className="site-container site-header-bar flex items-center justify-between gap-6 py-3 lg:py-4">
        <Link href="/" className="shrink-0 rounded-md" aria-label="ESN MESA München – home">
          <SiteBrand />
        </Link>
        <nav aria-label="Main" className="hidden xl:block">
          <NavLinks items={NAV} />
        </nav>
        <MobileMenu items={NAV} />
      </div>
    </header>
  );
}
