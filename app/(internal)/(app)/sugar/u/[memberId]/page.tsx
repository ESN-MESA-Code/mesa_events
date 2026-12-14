import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { appreciationEnabled } from "@/lib/features";
import { createSessionClient, getViewer } from "@/lib/supabase/session";
import { nowMs } from "@/lib/dates";
import { loadSugarBoard } from "@/lib/sugar/load";
import { composeHref, emptyBoardText, firstName, isUuid, possessive } from "@/lib/sugar/ui";
import { BoardHeader, EmptyBoard, StickyThank, SugarSectionTabs, SUGAR_PAGE } from "@/components/sugar/BoardChrome";
import { BoardNotes } from "@/components/sugar/BoardNotes";
import { Avatar } from "@/components/sugar/RecipientCombobox";

export const metadata: Metadata = { title: "Sugar Board" };

// Another member's board: public notes only, "Thank <name>" (spec "Boards").
// On ≥ 1280 px a profile header sits left of the notes.
export default async function MemberSugarPage({ params }: { params: Promise<{ memberId: string }> }) {
  if (!(await appreciationEnabled())) notFound();
  const { memberId } = await params;
  if (!isUuid(memberId)) notFound();
  const viewer = (await getViewer())!;
  if (memberId.toLowerCase() === viewer.id) redirect("/sugar");
  const supabase = await createSessionClient();
  const { data: profile } = await supabase.from("profiles").select("id, full_name, email").eq("id", memberId.toLowerCase()).maybeSingle();
  if (!profile) notFound();
  const name = profile.full_name || profile.email.split("@")[0]!;
  const first = firstName(name);
  const page = await loadSugarBoard(supabase, { kind: "member", id: profile.id });
  const thank = { href: composeHref({ kind: "member", id: profile.id }), label: `Thank ${first}` };
  return (
    <div className={`${SUGAR_PAGE} space-y-4`}>
      <SugarSectionTabs current="sugar" />
      <BoardHeader title={`${possessive(first)} Sugar Board`} subtitle={name !== first ? name : undefined} back={{ href: "/sugar", label: "Back to your board" }} action={thank} />
      <div className="xl:grid xl:grid-cols-[14rem_minmax(0,1fr)] xl:items-start xl:gap-6">
        <aside className="hidden rounded-2xl bg-white p-5 text-center shadow-sm xl:block" aria-label="Profile">
          <div className="flex justify-center">
            <Avatar name={name} size={72} />
          </div>
          <p className="mt-3 font-bold text-[#1D1B3A]">{name}</p>
          <p className="text-xs text-[#5E5A72]">ESN MESA member</p>
        </aside>
        <BoardNotes
          board={{ kind: "member", id: profile.id }}
          tab="public"
          initial={page.notes}
          next={page.next}
          viewerId={viewer.id}
          now={nowMs()}
          empty={<EmptyBoard text={emptyBoardText(false, first)} action={thank} />}
        />
      </div>
      <StickyThank href={thank.href} label={thank.label} />
    </div>
  );
}
