// Google Chat's own markup (*bold*, <url|text>) around text members typed
// (2026-12-26). A title like "Quiz <3 *special*" must neither end the bold
// early nor start a link or a mention. Pure (tests/unit/chatMessages.test.ts).

/** Typed text on one line: characters that mean something to Chat are replaced by ones that look the same. */
export const plain = (s: string) => s.replace(/\s+/g, " ").replace(/</g, "‹").replace(/>/g, "›").replace(/\*/g, "∗").trim();

export const bold = (text: string) => `*${plain(text)}*`;

/** A link with words instead of a long address with an id in it. */
export const link = (url: string, label: string) => `<${url}|${plain(label).replace(/\|/g, "/")}>`;

/** What somebody wrote, its line breaks kept: “…”. */
export const quote = (s: string) => `“${s.trim().split(/\s*\n\s*/).map(plain).join("\n")}”`;
