import { redirect } from "next/navigation";

// The ranking is gone (appreciation M1, 2026-12-13: "no leaderboard, no
// sorting people by count"). Old links lead Home. Its data
// (public.leaderboard()) stays in the database.
export default function LeaderboardPage() {
  redirect("/");
}
