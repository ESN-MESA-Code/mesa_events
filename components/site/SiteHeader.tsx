import Image from "next/image";
import Link from "next/link";
import { NAV } from "@/content/site/site";
import { MobileMenu, NavLinks } from "./SiteNav";
import { buttonClass } from "./ui";

// Dark Blue header: the white section logo (unchanged), the sections, the
// magenta "See events" button. Compact once the page scrolls (CSS, site.css).
// Phones and tablets: logo + menu button; the full-screen menu holds the links
// and the button at the bottom.
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 bg-blue text-paper">
      <a
        href="#main"
        className="absolute left-4 top-2 z-50 -translate-y-24 rounded-full bg-paper px-5 py-3 font-black text-blue focus-visible:translate-y-0"
      >
        Skip to content
      </a>
      <div className="site-container site-header-bar flex items-center justify-between gap-6 py-3 lg:py-4">
        <Link href="/" className="shrink-0 rounded-md" aria-label="ESN MESA München – home">
          {/* The logo file carries its own clear space. */}
          <Image src="/esn-mesa-logo-white.png" alt="" width={600} height={334} loading="eager" className="site-header-logo h-14 w-auto lg:h-16" />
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
