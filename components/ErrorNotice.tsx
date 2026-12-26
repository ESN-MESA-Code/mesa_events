"use client";

import { useEffect } from "react";
import { Button, buttonVariants } from "@/components/ui";

/** What a page that failed shows (2026-12-26): what to do, and the code IT finds in the log. */
export function ErrorNotice({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;
  useEffect(() => console.error(error), [error]);
  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-gray-200 bg-white p-6 text-sm text-gray-700 shadow-sm" role="alert" data-testid="error-page">
      <h1 className="text-xl font-bold text-gray-900">Something went wrong</h1>
      <p className="mt-2">This page could not be shown. Nothing you saved before is lost. Try again – if it stays like this, tell IT{digest ? " and give them this code:" : "."}</p>
      {digest && <p className="mt-2 font-mono text-xs text-gray-500">{digest}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" onClick={() => retry()}>
          Try again
        </Button>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load: the app's state may be what failed */}
        <a href="/" className={buttonVariants({ variant: "outline" })}>
          Back to the start page
        </a>
      </div>
    </div>
  );
}
