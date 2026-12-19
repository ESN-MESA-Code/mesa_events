import { redirect } from "next/navigation";

// Moved to the Team dashboard (round 2026-12-19); old links keep working.
export default async function ReliabilityMoved({ searchParams }: { searchParams: Promise<{ months?: string; person?: string }> }) {
  const sp = await searchParams;
  const p = new URLSearchParams({ tab: "reliability" });
  if (sp.months) p.set("months", sp.months);
  if (sp.person) p.set("person", sp.person);
  redirect(`/team/shared?${p}`);
}
