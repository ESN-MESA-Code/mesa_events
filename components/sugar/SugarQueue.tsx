"use client";

// The Board/HR queue's rows: reported notes (author revealed, reasons,
// Keep / Remove) and participant notes waiting for approval (Approve /
// Decline). Cards on phones, a table from 1024 px.
import { callAction } from "@/lib/clientAction";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck } from "lucide-react";
import { approveSugar, declineSugar, resolveSugarReport } from "@/app/actions/sugar";
import { describeError } from "@/components/ActionButton";
import { useFeedback } from "@/components/Feedback";
import { Badge, Button } from "@/components/ui";
import type { ActionResult } from "@/lib/actions/core";
import type { SugarQueueItem } from "@/lib/sugar/load";
import { relativeDate } from "@/lib/sugar/ui";
import { SugarDrawing } from "@/components/sugar/SugarDrawing";

function author(item: SugarQueueItem): string {
  if (item.queue === "report") {
    const name = item.revealed_author_name ?? (item.source === "participant" ? "A participant" : "A former member");
    return item.is_anonymous ? `${name} (anonymous)` : name;
  }
  return item.author_name ?? (item.event_title ? `A participant of ${item.event_title}` : "A participant");
}

function reasons(item: SugarQueueItem): React.ReactNode {
  if (item.queue !== "report") return <span className="text-gray-500">Participant note{item.batch_size > 1 ? ` to ${item.batch_size} OCs` : ""}, waiting for approval</span>;
  return (
    <ul className="space-y-1">
      {item.reports.map((r) => (
        <li key={r.id}>
          <span className="text-gray-900">{r.reason || <em className="not-italic text-gray-500">No reason given</em>}</span>
          <span className="block text-xs text-gray-500">by {r.reporter_name ?? "a member"}</span>
        </li>
      ))}
    </ul>
  );
}

function Actions({ item, onDone }: { item: SugarQueueItem; onDone: (id: string) => void }) {
  const [pending, startTransition] = useTransition();
  const { toast, confirm } = useFeedback();
  const router = useRouter();
  const run = (fn: () => Promise<ActionResult<unknown>>, message: string) =>
    startTransition(async () => {
      const r = await callAction(fn);
      if (!r.ok) return toast(describeError(r) ?? "That did not work.", { tone: "error" });
      toast(message);
      onDone(item.id);
      router.refresh();
    });
  if (item.queue === "report") {
    return (
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(() => resolveSugarReport({ noteId: item.id, decision: "keep" }), "Kept – the note is back")} data-testid="queue-keep">
          Keep
        </Button>
        <Button
          type="button"
          size="sm"
          variant="destructive"
          disabled={pending}
          onClick={async () => {
            if (await confirm({ title: "Remove this note?", body: "It leaves the board for good.", confirmLabel: "Remove", danger: true }))
              run(() => resolveSugarReport({ noteId: item.id, decision: "remove" }), "Removed");
          }}
          data-testid="queue-remove"
        >
          Remove
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" disabled={pending} onClick={() => run(() => approveSugar({ noteId: item.id }), "Approved")} data-testid="queue-approve">
        Approve
      </Button>
      <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(() => declineSugar({ noteId: item.id }), "Declined")} data-testid="queue-decline">
        Decline
      </Button>
    </div>
  );
}

export function SugarQueue({ items: initial, now }: { items: SugarQueueItem[]; viewerId: string; now: number }) {
  const [items, setItems] = useState(initial);
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setItems(initial);
  }
  const done = (id: string) => setItems((list) => list.filter((i) => i.id !== id));
  if (!items.length) {
    return (
      <p className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-8 text-sm font-semibold text-emerald-800" data-testid="queue-empty">
        <CircleCheck className="h-5 w-5" aria-hidden="true" />
        Nothing to look at – no reported notes, nothing waiting.
      </p>
    );
  }
  const kind = (i: SugarQueueItem) => (i.queue === "report" ? <Badge tone="red">Reported</Badge> : <Badge tone="amber">Awaiting approval</Badge>);
  return (
    <>
      <ul className="space-y-3 lg:hidden" data-testid="queue-cards">
        {items.map((item) => (
          <li key={item.id} className="space-y-2 rounded-2xl border border-gray-200 bg-white p-4" data-testid="queue-item">
            <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
              {kind(item)}
              {relativeDate(item.created_at, now)}
            </div>
            <p className="text-sm text-gray-700">
              <span className="font-semibold text-gray-900">{author(item)}</span> → <span className="font-semibold text-gray-900">{item.recipient_name ?? "a former member"}</span>
              {item.visibility === "private" && <span className="text-gray-500"> · private</span>}
            </p>
            <p className="whitespace-pre-line break-words rounded-xl bg-[#F6F3EE] p-3 text-sm text-gray-900">{item.body}</p>
            {item.drawing_svg && <SugarDrawing svg={item.drawing_svg} alt={item.drawing_alt} className="w-40 rounded-lg bg-white" />}
            <div className="text-sm">{reasons(item)}</div>
            <Actions item={item} onDone={done} />
          </li>
        ))}
      </ul>
      <div className="hidden overflow-hidden rounded-2xl border border-gray-200 bg-white lg:block">
        <table className="w-full text-left text-sm" data-testid="queue-table">
          <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-600">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">
                Note
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Author
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                To
              </th>
              <th scope="col" className="w-1/3 px-4 py-3 font-semibold">
                Text
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Reason
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                <span className="sr-only">Decision</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 align-top">
            {items.map((item) => (
              <tr key={item.id} data-testid="queue-row">
                <td className="space-y-1 px-4 py-3">
                  {kind(item)}
                  <span className="block text-xs text-gray-500">{relativeDate(item.created_at, now)}</span>
                </td>
                <td className="px-4 py-3 font-medium text-gray-900">{author(item)}</td>
                <td className="px-4 py-3 text-gray-900">
                  {item.recipient_name ?? "a former member"}
                  {item.visibility === "private" && <span className="block text-xs text-gray-500">private</span>}
                </td>
                <td className="px-4 py-3">
                  <p className="whitespace-pre-line break-words text-gray-900">{item.body}</p>
                  {item.drawing_svg && <SugarDrawing svg={item.drawing_svg} alt={item.drawing_alt} className="mt-2 w-36 rounded-lg bg-[#F6F3EE]" />}
                </td>
                <td className="px-4 py-3">{reasons(item)}</td>
                <td className="px-4 py-3">
                  <Actions item={item} onDone={done} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
