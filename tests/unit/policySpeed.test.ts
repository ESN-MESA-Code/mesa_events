// Read policies look up who is asking once per query (2026-12-29): a bare
// is_team() or auth.uid() in a policy runs again for every row, which made
// the pages slow as soon as the past events were imported.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const DIR = "supabase/migrations";
/** From this migration on; it rewrote the read policies before it. */
const SINCE = "20261229000400";
const PER_QUERY = /(select\s+)?\b(?:(?:public\.)?(?:has_role\('[a-z]+'(?:::[a-z_.]+)?\)|(?:is_workspace_member|is_team|is_internal_planner|reads_every_team|auth_email|sees_board_meetings)\(\))|auth\.uid\(\))/gi;

export function perRowCalls(sql: string): string[] {
  const code = sql.replace(/--.*$/gm, "");
  return [...code.matchAll(/(?:create|alter)\s+policy\s[^;]*;/gi)]
    .map((m) => m[0])
    .filter((p) => !/\bfor\s+(insert|update|delete)\b/i.test(p))
    .flatMap((p) => [...p.matchAll(PER_QUERY)].filter((m) => !m[1]).map((m) => m[0]));
}

describe("read policies", () => {
  it("finds a bare check, and accepts one inside (select …)", () => {
    expect(perRowCalls("create policy \"a\" on public.x for select using (public.is_team() or p = auth.uid());")).toEqual(["public.is_team()", "auth.uid()"]);
    expect(perRowCalls("create policy \"a\" on public.x for select using ((select public.has_role('events')) or p = (select auth.uid()));")).toEqual([]);
  });

  it.each(readdirSync(DIR).filter((f) => f >= SINCE))("%s checks who is asking once per query", (file) => {
    expect(perRowCalls(readFileSync(`${DIR}/${file}`, "utf8"))).toEqual([]);
  });
});
