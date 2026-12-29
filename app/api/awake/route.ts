import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

// Supabase pauses a project on its free plan after about a week with too few
// requests (a semester break is enough), and the jobs inside the database may
// not count. Vercel's timer opens this address four times a day (vercel.json),
// on the live site and on staging; each time the app asks the database one
// question that anybody may ask, without an account.
//
// Open to all like /login, and tells nothing but whether the database answers.
// 503 when it does not: a project already paused is restored by hand (docs/DEPLOY.md).
export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await supabase.rpc("feature_enabled", { feature: "appreciation" }).abortSignal(AbortSignal.timeout(20_000));
  if (error) console.error("The database does not answer:", error.message);
  return Response.json({ ok: !error }, { status: error ? 503 : 200, headers: { "Cache-Control": "no-store" } });
}
