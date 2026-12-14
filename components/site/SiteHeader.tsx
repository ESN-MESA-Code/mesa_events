import Image from "next/image";
import Link from "next/link";
import { NAV } from "@/content/site/site";
import { MobileMenu, NavLinks } from "./SiteNav";
import { buttonClass } from "./ui";

// White header: the section logo in its colours (unchanged), the sections, the
// magenta "See events" button. Compact once the page scrolls (CSS, site.css).
// Phones and tablets: logo + menu button; the full-screen menu holds the links
// and the button at the bottom.
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper text-blue">
      <a
        href="#main"
        className="absolute left-4 top-2 z-50 -translate-y-24 rounded-full bg-blue px-5 py-3 font-black text-paper focus-visible:translate-y-0"
      >
        Skip to content
      </a>
      <div className="site-container site-header-bar flex items-center justify-between gap-6 py-2 lg:py-3">
        <Link href="/" className="shrink-0 rounded-md" aria-label="ESN MESA München – home">
          {/* A tenth of the file on every side is clear space: the header's padding stands in for it, so the logo itself can be large. */}
          <Image src="/esn-mesa-logo.png" alt="" width={600} height={334} loading="eager" className="site-header-logo -mx-2 -my-1 h-[84px] w-auto lg:h-[104px]" />
        </Link>
        <nav aria-label="Main" className="hidden xl:block">
          <NavLinks items={NAV} />
        </nav>
        <Link href="/events" className={buttonClass("primary", "hidden shrink-0 xl:inline-flex")}>
          See events
        </Link>
        <MobileMenu items={NAV} />
      </div>
    </header>
  );
}
