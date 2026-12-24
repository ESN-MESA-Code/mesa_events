// Renders the legal texts in legal/*.md for the pages that show them. The
// texts use {{placeholders}} for the facts in legal/details.json, so a change
// of address or email is one edit. Server only: reads the files from disk.
import fs from "node:fs";
import path from "node:path";
import { marked } from "marked";
import { LEGAL } from "@/lib/legal";

const DIR = path.join(/* turbopackIgnore: true */ process.cwd(), "legal");

/** Replaces {{a.b}} with the value at that path in details.json; unknown names fail loudly. */
export function fillPlaceholders(text: string, values: object = LEGAL): string {
  return text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, key: string) => {
    const value = key
      .split(".")
      .reduce<unknown>((obj, part) => (obj as Record<string, unknown> | undefined)?.[part], values);
    if (typeof value !== "string" && typeof value !== "number") {
      throw new Error(`legal texts: unknown placeholder {{${key}}}`);
    }
    return String(value);
  });
}

function read(name: string): string {
  return fillPlaceholders(fs.readFileSync(/* turbopackIgnore: true */ path.join(DIR, `${name}.md`), "utf8"));
}

/** A legal text as HTML (the files are ours, so no sanitising is needed). */
export function legalHtml(name: string): string {
  return marked.parse(read(name), { async: false });
}

/** Links in a form text open a new tab, so the form keeps what was entered. */
function inNewTab(html: string): string {
  return html.replace(/<a href="\//g, '<a target="_blank" rel="noopener" href="/');
}

/**
 * The data processing box, with the attendee key line (legal/form-attendee-key.en.md)
 * before the right to object when the browser gets a key (participant feedback on).
 */
function dataProcessingHtml(attendeeKey: boolean): string {
  const html = legalHtml("form-data-processing.en");
  if (!attendeeKey) return html;
  const line = legalHtml("form-attendee-key.en");
  const at = html.indexOf("<p><strong>You can object");
  return at < 0 ? html + line : html.slice(0, at) + line + html.slice(at);
}

/**
 * Everything the attendance form shows from legal/, rendered on the server.
 * `attendeeKey`: the form stores a browser key (self sign-ins while the
 * `appreciation` feature is on) – the notice then says so, and the form
 * records noticeVersion(true) (lib/legal.ts).
 */
export function attendanceFormTexts({ attendeeKey = false }: { attendeeKey?: boolean } = {}) {
  return {
    terms: inNewTab(legalHtml("form-terms.en")),
    dataProcessing: inNewTab(dataProcessingHtml(attendeeKey)),
    attendeeKey,
  };
}
