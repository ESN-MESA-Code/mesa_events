import { BookOpen } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/** The link HR keeps to the office hour / Stammtisch how-to (round 2026-12-19), null when none is set. */
export async function dutyGuideUrl(supabase: SupabaseClient<Database>): Promise<string | null> {
  const { data } = await supabase.from("app_settings").select("value").eq("key", "duty_guide_url").maybeSingle();
  const v = data?.value;
  return typeof v === "string" && /^https:\/\//.test(v) ? v : null;
}

/**
 * The how-to guide for office hours and Stammtisch: a link to a document
 * HR keeps (a Google Doc is the easiest to update and stays readable if the
 * app is ever gone). Nothing is shown while HR has not set one.
 */
export function DutyGuide({ url, compact = false }: { url: string | null; compact?: boolean }) {
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="duty-guide"
      className={
        compact
          ? "inline-flex items-center gap-1.5 text-sm font-medium text-esn hover:underline"
          : "flex items-center gap-3 rounded-xl border border-esn/20 bg-esn/5 px-4 py-3 text-sm text-esn-dark hover:bg-esn/10"
      }
    >
      <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>
        <strong>How-to: office hours and Stammtisch</strong>
        {!compact && <span className="block text-xs text-gray-600">What to do before, during and after – opens the guide</span>}
      </span>
    </a>
  );
}
