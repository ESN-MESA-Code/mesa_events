import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MonitorPlay } from "lucide-react";
import { appreciationEnabled } from "@/lib/features";
import { createSessionClient, getViewer } from "@/lib/supabase/session";
import { nowMs } from "@/lib/dates";
import { loadPendingSugar, loadSugarBoard, loadSugarTeams, loadSugarUnread } from "@/lib/sugar/load";
import { emptyBoardText, firstName, possessive } from "@/lib/sugar/ui";
import { BoardHeader, BoardTabs, EmptyBoard, StickyThank, SUGAR_PAGE } from "@/components/sugar/BoardChrome";
import { BoardNotes } from "@/components/sugar/BoardNotes";
import { PendingStrip } from "@/components/sugar/PendingStrip";

export const metadata: Metadata = { title: "Sugar" };

// The member's own Sugar Board (spec "Boards"): Public and "Private · only
// you", the team boards they are on ("Also on: IT team"), notes waiting for
// their OK above the public notes. Opening it marks the notes read.
export default async function MySugarPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  if (!(await appreciationEnabled())) notFound();
  const viewer = (await getViewer())!;
  const supabase = await createSessionClient();
  const tab = (await searchParams).tab === "private" ? "private" : "public";
  const [page, teams, pending, unread] = await Promise.all([
    loadSugarBoard(supabase, { kind: "member", id: viewer.id }, tab),
    loadSugarTeams(supabase),
    tab === "public" ? loadPendingSugar(supabase) : Promise.resolve([]),
    loadSugarUnread(supabase),
  ]);
  const mine = teams.filter((t) => t.mine);
  const now = nowMs();
  return (
    <div className={`${SUGAR_PAGE} space-y-4`}>
      <BoardHeader
        title={`${possessive(firstName(viewer.name))} Sugar Board`}
        subtitle={
          mine.length > 0 && (
            <span data-testid="also-on">
              Also on:{" "}
              {mine.map((t, i) => (
                <span key={t.team}>
                  {i > 0 && ", "}
                  <Link href={`/sugar/t/${t.team}`} className="font-medium text-esn underline-offset-2 hover:underline">
                    {t.label}
                  </Link>
                </span>
              ))}
            </span>
          )
        }
        action={{ href: "/sugar/new", label: "Thank someone" }}
        aside={
          // The website's Together page as a slideshow for the projector: the board's (2026-12-14).
          viewer.roles.includes("executive") && (
            <Link
              href="/show/setup"
              aria-label="Present the Together page"
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-2xl border border-[#DDD8E5] bg-white px-3.5 text-sm font-semibold text-[#1D1B3A] shadow-sm hover:border-[#1D1B3A]"
              data-testid="present-together"
            >
              <MonitorPlay className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Present Together</span>
            </Link>
          )
        }
      />
      <BoardTabs base="/sugar" tab={tab} />
      {tab === "public" && <PendingStrip notes={pending} viewerId={viewer.id} now={now} />}
      <BoardNotes
        key={tab}
        board={{ kind: "member", id: viewer.id }}
        tab={tab}
        initial={page.notes}
        next={page.next}
        viewerId={viewer.id}
        now={now}
        markSeen={{ board: "me", refresh: unread.unread > 0 }}
        empty={<EmptyBoard text={tab === "public" ? emptyBoardText(true, "") : "No private notes yet. Notes only for you will land here."} />}
      />
      <p className="pt-2 text-center text-[13px] text-[#5E5A72]">
        <Link href="/wrapped" className="font-medium text-esn underline-offset-2 hover:underline">
          Your Semester Wrapped
        </Link>
      </p>
      <StickyThank href="/sugar/new" label="Pass some sugar on" />
    </div>
  );
}
