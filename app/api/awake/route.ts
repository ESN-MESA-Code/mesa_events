import { createClient } from "@supabase/supabase-js";
import { sendAlert } from "@/lib/alerts";
import { databaseAwake } from "@/lib/databaseAwake";
import type { Database } from "@/types/database";

// Supabase pauses a project on its free plan after about a week with too few
// requests (a semester break is enough), and the jobs inside the database may
// not count. Vercel's timer opens this address four times a day (vercel.json),
// on the live site and on staging; each time the app asks the database one
// question that anybody may ask, without an account.
//
// Open to all like /login, and tells nothing but whether the database answers.
// When it does not: 503 and an alert to IT's Chat space (production only). A
// paused project is restored by hand (docs/DEPLOY.md).
export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const ok = await databaseAwake({
    ask: async () => {
      const { error } = await supabase.rpc("feature_enabled", { feature: "appreciation" }).abortSignal(AbortSignal.timeout(15_000));
      return error ? error.message || "no answer" : null;
    },
    alert: sendAlert,
  });
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
