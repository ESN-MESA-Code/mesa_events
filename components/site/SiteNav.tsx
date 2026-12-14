"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { buttonClass } from "./button";

type Item = { readonly href: string; readonly label: string };

/** The public path of the current page (also in the /site preview on the app host). */
function usePublicPath(): string {
  const path = usePathname() ?? "/";
  return path === "/site" ? "/" : path.startsWith("/site/") ? path.slice("/site".length) : path;
}

const isCurrent = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

export function NavLinks({ items }: { items: readonly Item[] }) {
  const path = usePublicPath();
  return (
    <ul className="flex items-center gap-0.5 2xl:gap-1">
      {items.map((item) => {
        const current = isCurrent(path, item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={current ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-3 text-[17px] font-bold transition-colors 2xl:px-4",
                current ? "bg-blue text-paper" : "text-blue hover:bg-[#EFF0FD]"
              )}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Menu button + full-screen menu (a modal dialog: focus stays inside, Esc closes). */
export function MobileMenu({ items }: { items: readonly Item[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const path = usePublicPath();

  // Close on navigation.
  useEffect(() => {
    ref.current?.close();
  }, [path]);

  return (
    <div className="xl:hidden">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => ref.current?.showModal()}
        className="inline-flex h-12 w-12 items-center justify-center rounded-[14px] bg-blue text-paper"
      >
        <span className="sr-only">Open menu</span>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
      <dialog
        ref={ref}
        aria-label="Menu"
        onClose={() => setOpen(false)}
        onToggle={(e) => setOpen((e.target as HTMLDialogElement).open)}
        className="m-0 h-dvh max-h-none w-full max-w-none bg-paper p-0 text-blue backdrop:bg-paper"
      >
        <div className="flex h-full flex-col px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-1 sm:px-8">
          <div className="flex items-center justify-between">
            {/* eslint-disable-next-line @next/next/no-img-element -- the dialog's logo needs no optimisation */}
            <img src="/esn-mesa-logo.png" alt="ESN MESA München" width={600} height={334} className="-mx-2 h-[84px] w-auto" />
            <button
              type="button"
              onClick={() => ref.current?.close()}
              className="inline-flex h-12 w-12 items-center justify-center rounded-[14px] bg-blue text-paper"
            >
              <span className="sr-only">Close menu</span>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <nav aria-label="Main" className="mt-5 flex-1 overflow-y-auto">
            <ul className="flex flex-col gap-1">
              {items.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => ref.current?.close()}
                    aria-current={isCurrent(path, item.href) ? "page" : undefined}
                    className="display flex min-h-12 items-center text-[32px] leading-tight aria-[current=page]:underline aria-[current=page]:decoration-cyan aria-[current=page]:decoration-4 aria-[current=page]:underline-offset-8 sm:text-[44px]"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <Link href="/events" onClick={() => ref.current?.close()} className={buttonClass("primary", "mt-6 w-full")}>
            See events
          </Link>
        </div>
      </dialog>
    </div>
  );
}
