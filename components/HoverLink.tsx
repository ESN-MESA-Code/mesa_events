"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

/** Passing over a link on the way elsewhere loads nothing; in a list the mouse passes over more of them. */
const REST_MS = { menu: 65, list: 120 };
/** A finger in a list may be about to scroll: the browser takes the touch back (pointercancel) before this. */
const TOUCH_MS = { menu: 0, list: 50 };

/**
 * A link that loads its page as soon as somebody is about to open it
 * (2026-12-29): the mouse rests on it, or a finger touches it. For the menu,
 * the page tabs and links to an event (components/Link.tsx) – every such load
 * is a page built by the server.
 *
 * Loading a page must change nothing (what a page marks as read, it marks in
 * the browser once it is shown). A page loaded ahead is used for 30 seconds at
 * most (`staleTimes` in next.config.ts); any action of the member drops it.
 */
export function HoverLink({ href, within = "menu", ...props }: Omit<React.ComponentProps<typeof Link>, "href" | "prefetch"> & { href: string; within?: "menu" | "list" }) {
  const router = useRouter();
  const pathname = usePathname();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const load = () => {
    // The page the member is on, or a browser asked to save data.
    if (href === pathname || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    router.prefetch(href, { kind: "full" });
  };
  const stop = () => clearTimeout(timer.current);
  const loadIn = (ms: number) => {
    stop();
    timer.current = setTimeout(load, ms);
  };
  return (
    <Link
      {...props}
      href={href}
      prefetch={false}
      onPointerEnter={(e) => {
        props.onPointerEnter?.(e);
        if (e.pointerType === "mouse") loadIn(REST_MS[within]);
      }}
      onPointerDown={(e) => {
        props.onPointerDown?.(e);
        if (e.pointerType !== "mouse") loadIn(TOUCH_MS[within]);
      }}
      onPointerLeave={(e) => {
        props.onPointerLeave?.(e);
        if (e.pointerType === "mouse") stop();
      }}
      onPointerCancel={(e) => {
        props.onPointerCancel?.(e);
        stop();
      }}
    />
  );
}
