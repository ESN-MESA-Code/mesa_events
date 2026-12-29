"use client";

import Link from "@/components/Link";
import { useEffect, useRef, useState } from "react";

/**
 * The member's avatar opens their profile menu (round 2026-10-30): who is
 * signed in, sign out. Payout details are on the Expenses page, My
 * events in the navigation (round 2026-11-03 (2)).
 */
export function ProfileMenu({ name, email, roles, initials, profileHref }: { name: string; email: string; roles: string; initials: string; profileHref?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  // Close on outside clicks and Escape (and when a link is followed).
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Your profile: ${name}`}
        className="relative flex items-center gap-2.5 rounded-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        data-testid="profile-button"
      >
        <span aria-hidden="true" className="h-8 w-8 rounded-full bg-white/15 ring-1 ring-white/40 flex items-center justify-center text-sm font-semibold shrink-0 hover:bg-white/25">
          {initials}
        </span>
        {/* The header bar shows the avatar only (it needs the room for the navigation); name and roles are in the menu. */}
        <span className="sr-only">
          <span data-testid="viewer-name">{name}</span> <span data-testid="viewer-roles">{roles}</span>
        </span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-2 w-72 overflow-hidden rounded-lg border border-gray-200 bg-white text-sm text-gray-800 shadow-xl" data-testid="profile-menu">
          <div className="border-b border-gray-100 px-4 py-3">
            <p className="font-medium text-gray-900">{name}</p>
            <p className="truncate text-xs text-gray-500">{email}</p>
            <p className="mt-1.5 text-xs font-medium text-esn">{roles}</p>
          </div>
          {/* The profile with "Appreciation & visibility" (appreciation features on). */}
          {profileHref && (
            <Link href={profileHref} role="menuitem" onClick={() => setOpen(false)} className="block px-4 py-2.5 hover:bg-gray-50" data-testid="profile-link">
              Profile &amp; visibility
            </Link>
          )}
          {/* Onboarding (docs/academy/README.md): for newcomers and anyone who wants a refresher. */}
          <Link href="/academy" role="menuitem" onClick={() => setOpen(false)} className="block px-4 py-2.5 hover:bg-gray-50" data-testid="academy-link">
            MESA Academy <span className="text-xs text-gray-500">– learn MESA</span>
          </Link>
          <form action="/auth/signout" method="post" className="border-t border-gray-100">
            <button role="menuitem" className="block w-full px-4 py-2.5 text-left hover:bg-gray-50">
              Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
