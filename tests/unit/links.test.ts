// The member area's links load nothing by themselves (components/Link.tsx): each such request may start another copy of the app.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : f.name.endsWith(".tsx") ? [join(dir, f.name)] : []));

it("no page or component of the member area uses Next.js' Link directly", () => {
  const own = ["components/Link.tsx", "components/HoverLink.tsx"];
  const direct = [...files("app/(internal)"), ...files("components")].filter((f) => !own.includes(f) && !f.startsWith("components/site/") && readFileSync(f, "utf8").includes('"next/link"'));
  expect(direct).toEqual([]);
});
