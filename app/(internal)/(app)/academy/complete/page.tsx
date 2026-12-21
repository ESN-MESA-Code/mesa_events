import type { Metadata } from "next";
import { getViewer } from "@/lib/supabase/session";
import { recommendedPaths } from "@/lib/academy/paths";
import { Completion } from "@/components/academy/Completion";

export const metadata: Metadata = { title: "MESA Ready – MESA Academy" };

// After Mission 05 (and all five): the welcome into MESA – badges, what you
// can do now, one next step in the app, your paths, the community.
export default async function CompletePage() {
  const viewer = (await getViewer())!;
  const first = viewer.name.split(/\s+/)[0] || viewer.name;
  const paths = recommendedPaths(viewer.roles).map(({ id, title, emoji, forWho }) => ({ id, title, emoji, forWho }));
  return <Completion first={first} paths={paths} />;
}
