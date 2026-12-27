"use client";

import { useId, useState } from "react";
import { Link2, Plus, X } from "lucide-react";
import { Button, Input } from "@/components/ui";
import { CONFIG, joinLinks, splitLinks } from "@/lib/description/template";

/** The links of a description (2026-12-27): a name and an address each; saved as lines, "Route | https://…". */
export function LinksField({ value, onChange, onBlur, gaps = false }: { value: string; onChange: (v: string) => void; onBlur?: () => void; /** A series' text: the address may stay open. */ gaps?: boolean }) {
  const id = useId();
  const [local, setLocal] = useState(() => splitLinks(value));
  // Rows without anything in them are only on the screen; a value from elsewhere (a template) wins.
  const rows = joinLinks(local) === value ? local : splitLinks(value);
  const put = (next: typeof rows) => {
    setLocal(next);
    onChange(joinLinks(next));
  };
  const set = (i: number, patch: Partial<(typeof rows)[number]>) => put(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return (
    <fieldset className="@container space-y-2" data-testid="links-field">
      <legend className="mb-1 text-sm font-medium text-gray-700">Links (optional)</legend>
      <p className="text-xs text-gray-500">
        The route, a ticket page, where to reserve gear.{gaps && " Is the address new each time? Write [fill in: link]."} MESA’s own sign-up link is not needed here.
      </p>
      <datalist id={`${id}-names`}>
        {["Route", "Buy your ticket", "Reserve your gear", "Menu", "Map", "Website", "Opening hours"].map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
      {rows.map((r, i) => (
        <div key={i} className="flex items-start gap-2 rounded-xl border border-gray-200 p-2.5" data-testid="link-row">
          <Link2 className="mt-3 size-4 shrink-0 text-gray-400" aria-hidden="true" />
          <div className="grid min-w-0 flex-1 gap-2 @lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <Input aria-label={`Name of link ${i + 1}`} list={`${id}-names`} placeholder="Route" maxLength={60} value={r.label} onChange={(e) => set(i, { label: e.target.value })} onBlur={onBlur} />
            <Input
              aria-label={`Address of link ${i + 1}`}
              inputMode="url"
              placeholder="https://www.komoot.com/tour/…"
              maxLength={600}
              value={r.url}
              onChange={(e) => set(i, { url: e.target.value })}
              onBlur={(e) => {
                const u = e.target.value.trim();
                // "komoot.com/tour/1" → with https://. That change saves itself; saving here too would send the old address.
                if (/^[\w-]+(\.[\w-]+)+([/?#]\S*)?$/.test(u)) set(i, { url: `https://${u}` });
                else onBlur?.();
              }}
            />
          </div>
          <Button type="button" size="sm" variant="ghost" aria-label={`Remove link ${i + 1}`} onClick={() => put(rows.filter((_, k) => k !== i))}>
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>
      ))}
      {rows.length < CONFIG.MAX_LINKS && (
        <Button type="button" size="sm" variant="outline" onClick={() => put([...rows, { label: "", url: "" }])}>
          <Plus className="size-4" aria-hidden="true" /> Add a link
        </Button>
      )}
    </fieldset>
  );
}
