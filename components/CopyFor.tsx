"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui";
import { textFor, type Channel, type DescriptionFields } from "@/lib/description/template";

const CHANNELS: Array<{ key: Channel; label: string; done: string }> = [
  { key: "telegram", label: "Telegram", done: "Copied for Telegram, with bold headings and named links." },
  { key: "pretix", label: "pretix", done: "Copied for pretix: paste it into the front page text." },
];

/** The post for each channel (2026-12-27): links have names there, not long addresses. */
export function CopyFor({ fields }: { fields: DescriptionFields }) {
  const [note, setNote] = useState("");
  async function copy(c: (typeof CHANNELS)[number]) {
    const { text, html } = textFor(c.key, fields);
    try {
      if (html && typeof ClipboardItem !== "undefined") {
        await navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([text], { type: "text/plain" }), "text/html": new Blob([html], { type: "text/html" }) })]);
      } else await navigator.clipboard.writeText(text);
      setNote(c.done);
    } catch {
      setNote("Could not copy – select the text in the preview instead.");
    }
  }
  return (
    <div className="mt-3 border-t border-gray-100 pt-3" data-testid="copy-for">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-gray-700">Copy for</span>
        {CHANNELS.map((c) => (
          <Button key={c.key} type="button" size="sm" variant="outline" onClick={() => copy(c)}>
            <Copy className="size-3.5" aria-hidden="true" /> {c.label}
          </Button>
        ))}
      </div>
      <p role="status" className="mt-1.5 min-h-4 text-xs text-gray-600">
        {note}
      </p>
    </div>
  );
}
