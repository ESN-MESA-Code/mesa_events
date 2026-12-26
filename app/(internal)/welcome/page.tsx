import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { appreciationEnabled } from "@/lib/features";
import { createSessionClient, getViewer } from "@/lib/supabase/session";
import { loadMyVisibility } from "@/lib/appreciation/visibility";
import { firstStartStep, safeNext } from "@/lib/appreciation/onboarding";
import { VisibilityStep } from "@/components/sugar/VisibilityStep";
import { StartChoice } from "@/components/StartChoice";

export const metadata: Metadata = { title: "Welcome" };

// The first-start steps, once per member, after the first login and the
// confidentiality rules, before Home: how visible to be (spec "First start
// (onboarding)", with the appreciation features on), then Academy or app
// (2026-12-26). Outside the member area's layout (it sends members here), so
// it cannot loop: once through, it sends them on.
export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (!viewer.accepted) redirect(`/confidentiality?next=${encodeURIComponent(next)}`);
  const enabled = await appreciationEnabled();
  // As in the layout: settings that cannot be read do not keep anyone out.
  const visibility = enabled ? await loadMyVisibility(await createSessionClient()).catch(() => null) : null;
  const step = firstStartStep(enabled, visibility, viewer.startChosen);
  if (!step) redirect(next);
  const firstName = viewer.name.split(/\s+/)[0] || viewer.name;
  if (step === "start" || !visibility) return <StartChoice next={next} firstName={firstName} />;
  return <VisibilityStep firstName={firstName} initial={{ quilt: visibility.quilt, constellation: visibility.constellation, screens: visibility.screens }} />;
}
