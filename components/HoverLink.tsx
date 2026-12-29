"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

/** Passing over a link on the way elsewhere loads nothing. */
const REST_MS = 65;

/**
 * A link that loads its page as soon as somebody is about to open it
 * (2026-12-29): the mouse rests on it, or a finger touches it. For the menu
 * and the page tabs only – every such load is a page built by the server.
 *
 * Loading a page must change nothing (what a page marks as read, it marks in
 * the browser once it is shown). A page loaded ahead is used for 30 seconds at
 * most (`staleTimes` in next.config.ts); any action of the member drops it.
 */
export function HoverLink({ href, ...props }: Omit<React.ComponentProps<typeof Link>, "href" | "prefetch"> & { href: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const load = () => {
    // The page the member is on, or a browser asked to save data.
    if (href === pathname || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    router.prefetch(href, { kind: "full" });
  };
  return (
    <Link
      {...props}
      href={href}
      prefetch={false}
      onPointerEnter={(e) => {
        if (e.pointerType !== "mouse") return;
        clearTimeout(timer.current);
        timer.current = setTimeout(load, REST_MS);
      }}
      onPointerLeave={() => clearTimeout(timer.current)}
      onPointerDown={(e) => e.pointerType !== "mouse" && load()}
    />
  );
}
