import { createSessionClient, getViewer } from "@/lib/supabase/session";

// The description texts of all series, { [series id]: fields }, for the
// series list (components/useBackground.ts). Members may read them (row level
// security).
export const dynamic = "force-dynamic";

export async function GET() {
  const viewer = await getViewer();
  if (!viewer?.accepted) return Response.json({ error: "Sign in first." }, { status: 401 });
  const { data, error } = await (await createSessionClient()).from("event_series_texts").select("format_id, fields");
  if (error) return Response.json({ error: "Not available." }, { status: 500 });
  return Response.json(Object.fromEntries(data.map((t) => [t.format_id, t.fields])), { headers: { "Cache-Control": "private, no-store" } });
}
