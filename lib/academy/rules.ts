// The reimbursement rules in force, for the Academy's receipt calculator: the
// newest version whose effective_from has passed (members may read them,
// RLS "Members read policies"); the spec's rules if none can be read.
import { createSessionClient } from "@/lib/supabase/session";
import { SPEC_RULES, type Rule } from "@/lib/reimbursement";
import { formatShortDate } from "@/lib/dates";

export async function rulesInForce(): Promise<{ rules: Rule[]; source: string }> {
  try {
    const supabase = await createSessionClient();
    const { data } = await supabase
      .from("reimbursement_policies")
      .select("version, effective_from, reimbursement_rules(*)")
      .lte("effective_from", new Date().toISOString())
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    const rules = (data?.reimbursement_rules ?? []) as unknown as Rule[];
    if (data && rules.length) return { rules, source: `in force in MESA (version ${data.version}, since ${formatShortDate(data.effective_from)})` };
  } catch {
    // Fall back below.
  }
  return { rules: SPEC_RULES, source: "of the MESA spec (the live rules could not be read)" };
}
