"use client";

import { useEffect, useState } from "react";
import type { PastEvent } from "@/lib/inspiration";

// Long lists a page does not need to appear (2026-12-29): fetched once it
// shows, kept in this tab's memory for a few minutes – never on disk – and
// not sent again with every action, as a page's own data is.
const KEEP_MS = 5 * 60_000;
const kept = new Map<string, { at: number; data: Promise<unknown> }>();

function load<T>(url: string): Promise<T> {
  const have = kept.get(url);
  if (have && Date.now() - have.at < KEEP_MS) return have.data as Promise<T>;
  const get = async () => {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return (await r.json()) as T;
  };
  // One more try: phones drop connections.
  const data = get().catch(() => get());
  kept.set(url, { at: Date.now(), data });
  data.catch(() => kept.delete(url));
  return data;
}

/** The data behind `url` (one of the app's own addresses), null until it is there; the last one while a newer one loads. */
export function useBackground<T>(url: string | null): { data: T | null; failed: boolean } {
  const [state, setState] = useState<{ data: T | null; failed: boolean }>({ data: null, failed: false });
  useEffect(() => {
    if (!url) return;
    let here = true;
    load<T>(url).then(
      (data) => here && setState({ data, failed: false }),
      () => here && setState((s) => ({ ...s, failed: true }))
    );
    return () => {
      here = false;
    };
  }, [url]);
  return state;
}

/** The earlier events a form's title offers and "Get inspired" shows (`texts`: with their descriptions); null until loaded. */
export function usePastEvents(wanted = true, texts = false): PastEvent[] | null {
  const { data, failed } = useBackground<PastEvent[]>(wanted ? `/api/past-events${texts ? "?texts=1" : ""}` : null);
  return data ?? (failed ? NONE : null);
}
const NONE: PastEvent[] = [];
