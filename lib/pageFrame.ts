// Which part of the screen a click will replace (components/PageFrame.tsx). Pure (tests/unit/pageFrame.test.ts).

/** Whether `path` is `within` or below it ("/" holds everything). */
export const holds = (within: string, path: string) => within === "/" || path === within || path.startsWith(`${within}/`);

/** Opens as a dialog over the page (the @modal slot): nothing is replaced. */
const OVERLAY = new Set(["/sugar/new"]);

/** The innermost of the frames on the page that holds the new path; null when the click stays on this page. */
export function frameFor(frames: readonly string[], from: string, to: string): string | null {
  if (from === to || OVERLAY.has(to)) return null;
  return frames.filter((f) => holds(f, to)).sort((a, b) => b.length - a.length)[0] ?? null;
}
