// Google Chat's own markup (*bold*, <url|text>) around text members typed
// (2026-12-26). A title like "Quiz <3 *special*" must neither end the bold
// early nor start a link or a mention. Pure (tests/unit/chatMessages.test.ts).

/** Typed text on one line: characters that mean something to Chat are replaced by ones that look the same. */
export const plain = (s: string) => s.replace(/\s+/g, " ").replace(/</g, "‹").replace(/>/g, "›").replace(/\*/g, "∗").trim();

export const bold = (text: string) => `*${plain(text)}*`;

/** A link with words instead of a long address with an id in it. */
export const link = (url: string, label: string) => `<${url}|${plain(label).replace(/\|/g, "/")}>`;

/** A message and what can be done about it: buttons where Chat allows them, else links on a line of their own (2026-12-28). */
export interface ChatPost {
  text: string;
  buttons: { label: string; url: string }[];
}

/** Both as text: direct messages, spaces the Chat app cannot post in, the demo outbox. */
export const postAsText = (p: string | ChatPost): string =>
  typeof p === "string" ? p : [p.text, ...(p.buttons.length ? [p.buttons.map((b) => link(b.url, b.label)).join("  ·  ")] : [])].join("\n");

/** What somebody wrote, its line breaks kept: “…”. */
export const quote = (s: string) => `“${s.trim().split(/\s*\n\s*/).map(plain).join("\n")}”`;
