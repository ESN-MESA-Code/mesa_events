import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { appreciationEnabled } from "@/lib/features";
import { createSessionClient, getViewer } from "@/lib/supabase/session";
import { loadMyVisibility } from "@/lib/appreciation/visibility";
import { safeNext } from "@/lib/appreciation/onboarding";
import { VisibilityStep } from "@/components/sugar/VisibilityStep";

export const metadata: Metadata = { title: "How visible do you want to be?" };

// The first-start visibility step (spec "First start (onboarding)"): once
// per member, after the first login and the confidentiality rules, before
// Home. Outside the member area's layout (it sends members here), so it
// cannot loop: once completed – Continue or Skip – it sends them on.
export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (!viewer.accepted) redirect(`/confidentiality?next=${encodeURIComponent(next)}`);
  if (!(await appreciationEnabled())) notFound();
  const visibility = await loadMyVisibility(await createSessionClient());
  if (!visibility || visibility.onboardingCompletedAt) redirect(next);
  return (
    <VisibilityStep
      next={next}
      firstName={viewer.name.split(/\s+/)[0] || viewer.name}
      initial={{ quilt: visibility.quilt, constellation: visibility.constellation, screens: visibility.screens }}
    />
  );
}
