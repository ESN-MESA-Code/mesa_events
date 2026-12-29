// What imported events lack, without anyone clicking (round 2026-11-01):
// a category from the keywords (one already set is kept) and a series, by
// the same rule as a new event's (settleLeftOver()). Ideas follow: accepted
// ones their event, open ones the suggestion from their title. Used by the
// demo seed, the archive import and `npm run sort:events`; writes with the
// service role.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { settleLeftOver } from "@/lib/actions/series";
import { suggestCategory } from "@/lib/formats";

type Db = SupabaseClient<Database>;

export interface SortingResult {
  /** Events that got a category (they had none). */
  categorized: number;
  /** Events that got a series. */
  linked: number;
  ideas: number;
  /** Titles left without a category (no keyword matched). */
  unmatched: string[];
}

function check<T>(res: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data as NonNullable<T>;
}

/** `createdBy`: only events of that tag (the demo); `proposers`: only their ideas; `dryRun`: count, write nothing. */
export async function applySuggestedSorting(db: Db, opts: { createdBy?: string; proposers?: string[]; dryRun?: boolean } = {}): Promise<SortingResult> {
  const categories = check(await db.from("event_categories").select("id, name, emoji, esn_type, keywords, active, sort"), "categories");
  let q = db
    .from("events")
    .select("id, title, category_id, format_id, descriptions(hook:approved_fields->>hook, intro:approved_fields->>intro)")
    .not("status", "in", "(dropped,cancelled)")
    .or("category_id.is.null,format_id.is.null")
    .limit(10000);
  if (opts.createdBy) q = q.eq("created_by", opts.createdBy);
  const rows = check(await q, "events");

  const result: SortingResult = { categorized: 0, linked: 0, ideas: 0, unmatched: [] };
  const byCategory = new Map<string, string[]>();
  for (const e of rows) {
    if (e.category_id) continue;
    const d = e.descriptions as { hook: string | null; intro: string | null } | null;
    const id = suggestCategory({ title: e.title, hook: d?.hook ?? "", intro: d?.intro ?? "" }, categories)?.id;
    if (id) byCategory.set(id, [...(byCategory.get(id) ?? []), e.id]);
    else result.unmatched.push(e.title);
  }
  for (const [category, ids] of byCategory) {
    result.categorized += ids.length;
    for (let i = 0; i < ids.length && !opts.dryRun; i += 200) check(await db.from("events").update({ category_id: category }).in("id", ids.slice(i, i + 200)), "category");
  }
  result.linked = opts.dryRun ? rows.filter((e) => !e.format_id).length : await settleLeftOver({ supabase: db }, opts);

  // Ideas without a category: accepted and merged ones like their event, open ones by their title.
  let iq = db.from("event_ideas").select("id, title, event_id").is("category_id", null).limit(10000);
  if (opts.proposers) iq = iq.in("proposer_id", opts.proposers);
  const ideas = check(await iq, "ideas");
  const linkedIds = ideas.map((i) => i.event_id).filter((id): id is string => !!id);
  const events = new Map<string, { category_id: string | null; format_id: string | null }>();
  for (let i = 0; i < linkedIds.length; i += 200) {
    for (const e of check(await db.from("events").select("id, category_id, format_id").in("id", linkedIds.slice(i, i + 200)), "idea events")) events.set(e.id, e);
  }
  for (const i of ideas) {
    const ev = i.event_id ? events.get(i.event_id) : undefined;
    const patch = ev?.category_id ? { category_id: ev.category_id, format_id: ev.format_id } : { category_id: suggestCategory({ title: i.title }, categories)?.id ?? null };
    if (!patch.category_id) continue;
    result.ideas++;
    if (!opts.dryRun) check(await db.from("event_ideas").update(patch).eq("id", i.id), "idea");
  }
  return result;
}
