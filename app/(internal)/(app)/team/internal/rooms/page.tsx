import type { Metadata } from "next";
import Link from "next/link";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { formatDateTime, formatShortDate, nowMs } from "@/lib/dates";
import { isInternalPlanner } from "@/lib/roles";
import { ROOM_SIZES, ROOM_STATUS, toRoom, type RoomRequest } from "@/lib/eventPlanning";
import { Badge, Card, CardContent, EmptyState } from "@/components/ui";
import { HandleRoom } from "@/components/rooms/HandleRoom";
import { PlannerTabs } from "../PlannerTop";

export const metadata: Metadata = { title: "Room bookings" };

// University rooms (round 2026-12-19): OCs ask for them on their event (or
// in the description's venue); HR sees every request here, books the room
// at the university and fills in room and address – which go into the
// event's location and the description by themselves. HR and the Vice
// President act; the Board reads.
export default async function RoomBookingsPage() {
  const viewer = await requirePageRole(["hr", "vice_president"], { boardMayRead: true, page: "Room bookings" });
  const canEdit = isInternalPlanner(viewer.roles);
  const supabase = await createSessionClient();
  const since = new Date(nowMs() - 60 * 86_400_000).toISOString();
  const { data } = await supabase
    .from("room_requests")
    .select("*, events!inner(id, title, starts_at, status)")
    .or(`status.eq.requested,ends_at.gte.${since}`)
    .order("starts_at")
    .limit(300);
  type Row = RoomRequest & { event: { id: string; title: string; starts_at: string; status: string }; raw: { street: string; postal: string; city: string } };
  const rows: Row[] = (data ?? []).map((r) => ({
    ...toRoom(r),
    event: r.events as unknown as Row["event"],
    raw: { street: r.address_street ?? "", postal: r.address_postal_code ?? "", city: r.address_city ?? "" },
  }));
  const now = nowMs();
  const waiting = rows.filter((r) => r.status === "requested");
  const booked = rows.filter((r) => r.status === "booked" && Date.parse(r.endsAt) >= now);
  const past = rows.filter((r) => !waiting.includes(r) && !booked.includes(r)).reverse();

  return (
    <>
      <PlannerTabs
        tab="rooms"
        links={{ calendar: "/team/internal", roster: "/team/internal/roster", rooms: "/team/internal/rooms" }}
        rooms={waiting.length}
        readOnly={!canEdit}
        description="University rooms the OCs asked for. Book the room, then fill in room and address here – the OC is told and the event's location and description follow."
      />
      <div className="space-y-6">
        <section aria-label="Waiting" className="space-y-3" data-testid="rooms-waiting">
          <h2 className="text-lg font-semibold">Waiting for a room ({waiting.length})</h2>
          {waiting.length ? waiting.map((r) => <RoomCard key={r.id} r={r} canEdit={canEdit} />) : <EmptyState>No request waits.</EmptyState>}
        </section>
        <section aria-label="Booked" className="space-y-3" data-testid="rooms-booked">
          <h2 className="text-lg font-semibold">Booked, coming up ({booked.length})</h2>
          {booked.length ? booked.map((r) => <RoomCard key={r.id} r={r} canEdit={canEdit} />) : <EmptyState>Nothing booked ahead.</EmptyState>}
        </section>
        {past.length > 0 && (
          <section aria-label="Earlier" className="space-y-2">
            <h2 className="text-lg font-semibold">Earlier and cancelled</h2>
            <Card>
              <ul className="divide-y divide-gray-100 text-sm">
                {past.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
                    <Link href={`/events/${r.eventId}#rooms`} className="min-w-0 flex-1 font-medium text-esn hover:underline">
                      {r.event.title} <span className="font-normal text-gray-500">· {formatShortDate(r.startsAt)}</span>
                    </Link>
                    {r.room && <span className="text-gray-600">{r.room}</span>}
                    <Badge tone={ROOM_STATUS[r.status].tone}>{ROOM_STATUS[r.status].label.split(" – ")[0]}</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        )}
      </div>
    </>
  );
}

function RoomCard({ r, canEdit }: { r: RoomRequest & { event: { title: string }; raw: { street: string; postal: string; city: string } }; canEdit: boolean }) {
  return (
    <Card data-testid="room-card">
      <CardContent className="grid gap-4 pt-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="space-y-1 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/events/${r.eventId}#rooms`} className="font-semibold text-gray-900 hover:text-esn">
              {r.event.title}
            </Link>
            <Badge tone={ROOM_STATUS[r.status].tone}>{ROOM_STATUS[r.status].label.split(" – ")[0]}</Badge>
          </div>
          <p className="font-medium">
            {formatDateTime(r.startsAt)} – {formatDateTime(r.endsAt).split(", ").pop()}
          </p>
          <p className="text-gray-700">
            {r.people} people · {ROOM_SIZES.find((s) => s.id === r.size)?.label}
          </p>
          {r.requirements && <p className="whitespace-pre-line text-gray-700">“{r.requirements}”</p>}
          {r.requestedBy && <p className="text-xs text-gray-500">asked by {r.requestedBy}</p>}
          {r.status === "booked" && (
            <p className="pt-1 text-emerald-800">
              {r.room}
              {r.address && ` · ${r.address}`}
              {r.handledBy && <span className="block text-xs text-gray-500">booked by {r.handledBy}</span>}
            </p>
          )}
        </div>
        {canEdit && <HandleRoom requestId={r.id} booked={r.status === "booked"} initial={{ room: r.room, street: r.raw.street, postalCode: r.raw.postal, city: r.raw.city, note: r.hrNote }} />}
      </CardContent>
    </Card>
  );
}
