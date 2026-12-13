// Markdown of the website's own content modules (content/site) as HTML.
// The texts are ours (in the repo), never from users or the database – event
// descriptions are rendered as plain text paragraphs instead (see textParagraphs).
import { Marked } from "marked";

const marked = new Marked({ async: false, gfm: true, breaks: false });
marked.use({
  renderer: {
    // Links to other sites open in a new tab, without access to this page.
    link({ href, text, tokens }) {
      const inner = tokens ? this.parser.parseInline(tokens) : text;
      const external = /^https?:\/\//i.test(href);
      const safe = /^(https?:|mailto:|\/|#)/i.test(href) ? href : "#";
      return external ? `<a href="${escapeAttr(safe)}" target="_blank" rel="noopener noreferrer">${inner}</a>` : `<a href="${escapeAttr(safe)}">${inner}</a>`;
    },
  },
});

function escapeAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Repo Markdown as HTML, headings shifted so the page's own h1/h2 stay on top. */
export function markdownHtml(md: string, opts: { minHeading?: 2 | 3 } = {}): string {
  const min = opts.minHeading ?? 2;
  // The current site's texts use ### and #### freely: map the top level found to `min`.
  const levels = [...md.matchAll(/^(#{1,6})\s/gm)].map((m) => m[1]!.length);
  const top = levels.length ? Math.min(...levels) : min;
  const shift = min - top;
  const shifted = shift === 0 ? md : md.replace(/^(#{1,6})(\s)/gm, (_, h: string, sp: string) => `${"#".repeat(Math.min(6, Math.max(1, h.length + shift)))}${sp}`);
  return marked.parse(shifted) as string;
}

/** Plain text (e.g. an event description from the database) as paragraphs, no markup. */
export function textParagraphs(text: string | null): string[] {
  return (text ?? "")
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** A Markdown text split at its top-level headings: [{ title, body }] (text before the first heading has title ""). */
export function markdownSections(md: string): { title: string; body: string }[] {
  const levels = [...md.matchAll(/^(#{1,6})\s/gm)].map((m) => m[1]!.length);
  if (!levels.length) return [{ title: "", body: md.trim() }];
  const top = Math.min(...levels);
  const re = new RegExp(`^${"#".repeat(top)}\\s+(.*)$`, "gm");
  const out: { title: string; body: string }[] = [];
  let last = 0;
  let title = "";
  for (const m of md.matchAll(re)) {
    const body = md.slice(last, m.index).trim();
    if (body || title) out.push({ title, body });
    title = m[1]!.trim();
    last = m.index! + m[0].length;
  }
  out.push({ title, body: md.slice(last).trim() });
  return out;
}
