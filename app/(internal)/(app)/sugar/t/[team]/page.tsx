import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { appreciationEnabled } from "@/lib/features";
import { createSessionClient, getViewer } from "@/lib/supabase/session";
import { nowMs } from "@/lib/dates";
import { loadSugarBoard, loadSugarTeams, loadSugarUnread } from "@/lib/sugar/load";
import { composeHref, emptyBoardText, isSugarTeam, possessive } from "@/lib/sugar/ui";
import { BoardHeader, BoardTabs, EmptyBoard, StickyThank, SugarSectionTabs, SUGAR_PAGE } from "@/components/sugar/BoardChrome";
import { BoardNotes } from "@/components/sugar/BoardNotes";

export const metadata: Metadata = { title: "Team Sugar Board" };

// A team's board (spec "Boards"): public notes and "Thank <team>". Members of
// the team also get its private notes (private = the whole team) and opening
// it marks the team's notes read.
export default async function TeamSugarPage({ params, searchParams }: { params: Promise<{ team: string }>; searchParams: Promise<{ tab?: string }> }) {
  if (!(await appreciationEnabled())) notFound();
  const { team } = await params;
  if (!isSugarTeam(team)) notFound();
  const viewer = (await getViewer())!;
  const supabase = await createSessionClient();
  const teams = await loadSugarTeams(supabase);
  const info = teams.find((t) => t.team === team);
  if (!info) notFound();
  const tab = info.mine && (await searchParams).tab === "private" ? "private" : "public";
  const [page, unread] = await Promise.all([loadSugarBoard(supabase, { kind: "team", id: team }, tab), info.mine ? loadSugarUnread(supabase) : null]);
  const thank = { href: composeHref({ kind: "team", id: team }), label: `Thank the ${info.label}` };
  return (
    <div className={`${SUGAR_PAGE} space-y-4`}>
      <SugarSectionTabs current="sugar" />
      <BoardHeader
        title={`${possessive(info.label)} Sugar Board`}
        subtitle={info.mine ? "You are on this team" : undefined}
        back={{ href: "/sugar", label: "Back to your board" }}
        action={thank}
      />
      {info.mine && <BoardTabs base={`/sugar/t/${team}`} tab={tab} privateLabel="Private · only the team" />}
      <BoardNotes
        key={tab}
        board={{ kind: "team", id: team }}
        tab={tab}
        initial={page.notes}
        next={page.next}
        viewerId={viewer.id}
        now={nowMs()}
        markSeen={info.mine ? { board: team, refresh: (unread?.unread ?? 0) > 0 } : null}
        empty={<EmptyBoard text={tab === "private" ? "No private notes for the team yet." : emptyBoardText(false, `the ${info.label}`)} action={tab === "public" ? thank : undefined} />}
      />
      <StickyThank href={thank.href} label={thank.label} />
    </div>
  );
}
