import { redirect } from "next/navigation";

// Moved to the Team dashboard (round 2026-12-19); old links keep working.
export default async function ActivityMoved({ searchParams }: { searchParams: Promise<{ semester?: string }> }) {
  const sp = await searchParams;
  redirect(`/team/shared${sp.semester ? `?semester=${encodeURIComponent(sp.semester)}` : ""}`);
}
