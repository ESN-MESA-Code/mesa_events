import { createSessionClient, getViewer } from "@/lib/supabase/session";
import { loadPast } from "@/lib/sortingLoad";

// The previous events, for the forms' suggestions and "Get inspired"
// (components/useBackground.ts). Only what the member may read: the database
// decides (public.inspiration_events()).
//   GET            → without their texts
//   GET ?texts=1   → with hook, intro, venue, price and photo folder
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await getViewer();
  if (!viewer?.accepted) return Response.json({ error: "Sign in first." }, { status: 401 });
  const past = await loadPast(await createSessionClient(), new URL(request.url).searchParams.get("texts") === "1");
  if (!past) return Response.json({ error: "Not available." }, { status: 500 });
  return Response.json(past, { headers: { "Cache-Control": "private, no-store" } });
}
