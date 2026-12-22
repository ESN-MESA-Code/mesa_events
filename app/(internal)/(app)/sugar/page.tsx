import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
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
    <div className={`${SUGAR_PAGE} space-y-6`}>
      <BoardHeader
        title={`${possessive(firstName(viewer.name))} Sugar Board`}
        subtitle={
          <>
            Thanks from the people you organise with. Notes for you land here; give some back with Thank someone.
            {mine.length > 0 && (
            <span className="block" data-testid="also-on">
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
            )}
          </>
        }
        action={{ href: "/sugar/new", label: "Thank someone" }}
      />
      <BoardTabs base="/sugar" tab={tab} />
      {tab === "public" && <PendingStrip notes={pending} viewerId={viewer.id} now={now} />}
      {tab === "public" && pending.length > 0 && <h2 className="pt-2 text-lg font-bold tracking-tight text-gray-900">On your board</h2>}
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
      <p className="pt-2 text-center text-[13px] text-gray-500">
        <Link href="/wrapped" className="font-medium text-esn underline-offset-2 hover:underline">
          Your Semester Wrapped
        </Link>
      </p>
      <StickyThank href="/sugar/new" label="Pass some sugar on" />
    </div>
  );
}
