import { appreciationEnabled } from "@/lib/features";
import { createSessionClient, getViewer } from "@/lib/supabase/session";
import { loadComposeData } from "@/components/sugar/composeData";
import { ComposeModal } from "@/components/sugar/ComposeShell";

// /sugar/new opened from a page of the app (a client-side link): the compose
// form as a dialog over that page – full screen on phones, 560 px wide from
// 1024 px. Loaded directly, /sugar/new is the page (app/(internal)/(app)/sugar/new).
export default async function ComposeDialog({ searchParams }: { searchParams: Promise<{ to?: string; event?: string }> }) {
  if (!(await appreciationEnabled())) return null;
  const viewer = await getViewer();
  if (!viewer?.accepted) return null;
  const data = await loadComposeData(await createSessionClient(), viewer, await searchParams);
  return <ComposeModal data={data} />;
}
