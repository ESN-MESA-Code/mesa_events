import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { appreciationEnabled } from "@/lib/features";
import { createSessionClient, getViewer } from "@/lib/supabase/session";
import { loadComposeData } from "@/components/sugar/composeData";
import { ComposePage } from "@/components/sugar/ComposeShell";

export const metadata: Metadata = { title: "New sugar" };

// Compose a note (spec "Compose"): this page when opened directly (deep
// links, a refresh); from a page of the app it opens as a dialog instead
// (app/(internal)/(app)/@modal/(.)sugar/new). Prefill: ?to=member:<id> |
// team:<role> and ?event=<id>.
export default async function NewSugarPage({ searchParams }: { searchParams: Promise<{ to?: string; event?: string }> }) {
  if (!(await appreciationEnabled())) notFound();
  const viewer = (await getViewer())!;
  const data = await loadComposeData(await createSessionClient(), viewer, await searchParams);
  return <ComposePage data={data} />;
}
