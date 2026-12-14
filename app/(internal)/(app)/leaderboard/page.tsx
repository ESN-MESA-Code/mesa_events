import { redirect } from "next/navigation";
import { appreciationEnabled } from "@/lib/features";

// The ranking is gone (appreciation M1, 2026-12-13: "no leaderboard, no
// sorting people by count"). Old links lead to the Semester Quilt, or Home
// while the appreciation features are off. Its data (public.leaderboard())
// stays in the database.
export default async function LeaderboardPage() {
  redirect((await appreciationEnabled()) ? "/together" : "/");
}
