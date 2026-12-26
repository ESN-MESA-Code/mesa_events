"use client";

// One sugar note (spec "Boards"): author line, "Event participant" badge,
// event chip, the text, the drawing (only ever as <img src="data:…">),
// reactions on public notes or the lock line on private ones, the relative
// date; a soft tint that cycles and means nothing. The overflow menu:
// Report (with a reason), Hide from my board (recipient), Delete (author,
// 24 hours). The database decides what may be done (can_* flags).
import { callAction } from "@/lib/clientAction";
import { useCallback, useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, EllipsisVertical, Lock, X } from "lucide-react";
import { deleteOwnSugar, hideSugar, reportSugar } from "@/app/actions/sugar";
import { describeError } from "@/components/ActionButton";
import { useFeedback } from "@/components/Feedback";
import { Button } from "@/components/ui";
import type { ActionResult } from "@/lib/actions/core";
import type { SugarNote } from "@/lib/sugar/load";
import { authorLine, noteAnchor, noteTilt, noteTint, relativeDate, REPORT_REASON_MAX } from "@/lib/sugar/ui";
import { cn } from "@/lib/utils";
import { Reactions, useReactionState, type ReactionState } from "@/components/sugar/Reactions";
import { SugarDrawing } from "@/components/sugar/SugarDrawing";

function lockLine(note: SugarNote, viewerId: string): string {
  if (note.recipient_team) return `Only the ${note.recipient_name ?? "team"} can see this`;
  return note.recipient_id === viewerId ? "Only you can see this" : `Only ${note.recipient_name ?? "they"} can see this`;
}

export function NoteCard({
  note,
  viewerId,
  index,
  now,
  onRemoved,
  footer,
  highlight,
  arrive,
}: {
  note: SugarNote;
  viewerId: string;
  index: number;
  now: number;
  onRemoved?: (id: string) => void;
  /** Replaces reactions / lock line (the approval buttons of the pending strip). */
  footer?: React.ReactNode;
  highlight?: boolean;
  /** Just arrived (sent a moment ago): drops in. */
  arrive?: boolean;
}) {
  const { from, to } = authorLine(note, viewerId);
  const headingId = useId();
  const [open, setOpen] = useState(false);
  const [reactions, setReactions] = useReactionState(note.reactions, note.my_reactions);
  const tint = noteTint(index);
  return (
    <article
      id={noteAnchor(note.id)}
      tabIndex={-1}
      aria-labelledby={headingId}
      className={cn(
        "sugar-paper relative flex scroll-mt-24 flex-col gap-2 rounded-2xl p-3 text-gray-900 outline-none sm:p-3.5",
        highlight && "ring-2 ring-esn-magenta ring-offset-2 ring-offset-[#f4f5fa]",
        arrive && "sugar-arrive"
      )}
      style={{ backgroundColor: tint, ["--tilt" as string]: `${noteTilt(index)}deg` }}
      data-testid="note-card"
    >
      <div className="flex items-start gap-1">
        <h3 id={headingId} className="min-w-0 flex-1 pt-0.5 text-xs leading-snug text-gray-500">
          <span className="font-semibold text-gray-900">{from}</span> <span aria-hidden="true">→</span>
          <span className="sr-only">to</span> <span className="font-semibold text-gray-900">{to}</span>
        </h3>
        <NoteMenu note={note} onRemoved={onRemoved} />
      </div>
      <NoteMeta note={note} />
      {/* The note's text (and drawing) opens it big. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="-mx-1 block rounded-lg px-1 text-left focus-visible:outline-2 focus-visible:outline-ring"
        data-testid="open-note"
      >
        <span className="block whitespace-pre-line break-words text-[14px] leading-snug lg:text-[15px]">{note.body}</span>
        {note.drawing_svg && (
          <span className="mt-2 block rounded-lg bg-white/60">
            <SugarDrawing svg={note.drawing_svg} alt={note.drawing_alt} className="w-full" />
          </span>
        )}
      </button>
      {footer ?? <NoteFooter note={note} viewerId={viewerId} reactions={reactions} setReactions={setReactions} />}
      <p className="text-[11px] text-gray-500">
        <time dateTime={note.created_at}>{relativeDate(note.created_at, now)}</time>
      </p>
      {open && (
        <OpenNote
          note={note}
          from={from}
          to={to}
          tint={tint}
          now={now}
          footer={footer ?? <NoteFooter note={note} viewerId={viewerId} reactions={reactions} setReactions={setReactions} />}
          onClose={() => setOpen(false)}
        />
      )}
    </article>
  );
}

function NoteMeta({ note }: { note: SugarNote }) {
  if (note.source !== "participant" && !note.event_title) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {note.source === "participant" && <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-[#006C94]">Event participant</span>}
      {note.event_title && (
        <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-white/70 px-2 py-0.5 text-[11px] font-medium text-gray-900">
          <CalendarDays className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{note.event_title}</span>
        </span>
      )}
    </div>
  );
}

function NoteFooter({ note, viewerId, reactions, setReactions }: { note: SugarNote; viewerId: string; reactions: ReactionState; setReactions: (s: ReactionState) => void }) {
  return (
    <>
      {note.reactions && note.visibility === "public" && note.status === "visible" && (
        <Reactions noteId={note.id} state={reactions} setState={setReactions} canReact={note.can_react} />
      )}
      {note.visibility === "private" && (
        <p className="flex items-center gap-1.5 text-xs text-gray-500">
          <Lock className="h-3 w-3" aria-hidden="true" />
          {lockLine(note, viewerId)}
        </p>
      )}
    </>
  );
}

/** The note big, in a dialog: the drawing large and replaying, the reactions. */
function OpenNote({
  note,
  from,
  to,
  tint,
  now,
  footer,
  onClose,
}: {
  note: SugarNote;
  from: string;
  to: string;
  tint: string;
  now: number;
  footer: React.ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="m-auto w-[min(34rem,calc(100vw-1.5rem))] overflow-visible bg-transparent p-0 backdrop:bg-gray-900/55 backdrop:backdrop-blur-[2px]"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      data-testid="open-note-dialog"
    >
      <div className="sugar-paper sugar-arrive relative space-y-3 rounded-[22px] p-5 text-gray-900 sm:p-7" style={{ backgroundColor: tint }}>
        <div className="flex items-start gap-2">
          <h2 id={titleId} className="min-w-0 flex-1 text-sm text-gray-500">
            <span className="font-semibold text-gray-900">{from}</span> <span aria-hidden="true">→</span>
            <span className="sr-only">to</span> <span className="font-semibold text-gray-900">{to}</span>
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" autoFocus className="-mr-2 -mt-2 flex h-9 w-9 items-center justify-center rounded-full text-gray-500 hover:bg-white/70 hover:text-gray-900">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <NoteMeta note={note} />
        <p className="whitespace-pre-line break-words text-lg font-medium leading-relaxed sm:text-xl">{note.body}</p>
        {note.drawing_svg && (
          <div className="rounded-xl bg-white/70 p-2">
            <SugarDrawing svg={note.drawing_svg} alt={note.drawing_alt} className="w-full" replay />
          </div>
        )}
        {footer}
        <p className="text-xs text-gray-500">
          <time dateTime={note.created_at}>{relativeDate(note.created_at, now)}</time>
        </p>
      </div>
    </dialog>
  );
}

/** The overflow menu (Report, Hide from my board, Delete). */
function NoteMenu({ note, onRemoved }: { note: SugarNote; onRemoved?: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const { confirm, toast } = useFeedback();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const canReport = !note.is_mine;
  const items = [canReport && "report", note.can_hide && "hide", note.can_delete && "delete"].filter(Boolean) as ("report" | "hide" | "delete")[];

  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    ref.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  if (!items.length) return null;

  function done(message: string) {
    toast(message);
    onRemoved?.(note.id);
    router.refresh();
  }

  function run(action: (input: unknown) => Promise<ActionResult<unknown>>, message: string) {
    startTransition(async () => {
      const r = await callAction(() => action({ noteId: note.id }));
      if (!r.ok) toast(describeError(r) ?? "That did not work.", { tone: "error" });
      else done(message);
    });
  }

  async function choose(item: "report" | "hide" | "delete") {
    setOpen(false);
    if (item === "report") setReporting(true);
    if (item === "hide" && (await confirm({ title: "Hide this note from your board?", body: "Nobody sees it on the board any more. This cannot be undone here.", confirmLabel: "Hide it" })))
      run(hideSugar, "Hidden from your board");
    if (item === "delete" && (await confirm({ title: "Delete your note?", body: "It disappears from the board for good.", confirmLabel: "Delete", danger: true })))
      run(deleteOwnSugar, "Note deleted");
  }

  function onMenuKey(e: React.KeyboardEvent) {
    const all = [...(ref.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const i = all.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      all[(i + 1) % all.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      all[(i - 1 + all.length) % all.length]?.focus();
    } else if (e.key === "Tab") close();
  }

  const labels = { report: "Report", hide: "Hide from my board", delete: "Delete my note" } as const;
  return (
    <div ref={ref} className="relative -mr-1 -mt-1 shrink-0">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label="More for this note"
        disabled={pending}
        onClick={() => setOpen((v) => !v)}
        className="flex h-8 w-8 items-center justify-center rounded-full text-gray-500 hover:bg-white/70 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-ring"
        data-testid="note-menu"
      >
        <EllipsisVertical className="h-4 w-4" aria-hidden="true" />
      </button>
      {open && (
        <div id={menuId} role="menu" aria-label="Note actions" onKeyDown={onMenuKey} className="absolute right-0 z-30 mt-1 w-48 overflow-hidden rounded-xl border border-gray-200 bg-white py-1 text-sm shadow-xl">
          {items.map((item) => (
            <button key={item} type="button" role="menuitem" tabIndex={-1} onClick={() => void choose(item)} className={cn("block w-full px-3.5 py-2.5 text-left hover:bg-gray-50 focus:bg-gray-50 focus:outline-none", item === "delete" ? "text-red-700" : "text-gray-800")}>
              {labels[item]}
            </button>
          ))}
        </div>
      )}
      {reporting && (
        <ReportDialog
          onClose={() => {
            setReporting(false);
            buttonRef.current?.focus();
          }}
          onSubmit={(reason) =>
            new Promise<string | null>((resolve) =>
              startTransition(async () => {
                const r = await callAction(() => reportSugar({ noteId: note.id, reason }));
                if (!r.ok) return resolve(describeError(r) ?? "Reporting did not work.");
                resolve(null);
                done("Thanks for telling us. Board and HR will have a look.");
              })
            )
          }
        />
      )}
    </div>
  );
}

/** Report with a reason (optional, up to 300 characters) – a modal <dialog> like the app's confirm. */
function ReportDialog({ onClose, onSubmit }: { onClose: () => void; onSubmit: (reason: string) => Promise<string | null> }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const titleId = useId();
  const reasonId = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl border border-gray-200 bg-white p-0 shadow-xl backdrop:bg-gray-900/40"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      data-testid="report-dialog"
    >
      <form
        className="space-y-3 p-5"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const err = await onSubmit(reason.trim());
          setBusy(false);
          if (err) setError(err);
          else onClose();
        }}
      >
        <h2 id={titleId} className="text-base font-semibold text-gray-900">
          Report this note?
        </h2>
        <p className="text-sm text-gray-600">It leaves the board until Board and HR have looked at it. They do not tell the author who reported it.</p>
        <div>
          <label htmlFor={reasonId} className="mb-1 block text-sm font-medium text-gray-700">
            What is wrong with it? (optional)
          </label>
          <textarea
            id={reasonId}
            value={reason}
            onChange={(e) => setReason(e.target.value.slice(0, REPORT_REASON_MAX))}
            maxLength={REPORT_REASON_MAX}
            rows={3}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            data-testid="report-reason"
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="destructive" disabled={busy} data-testid="report-submit">
            Report
          </Button>
        </div>
      </form>
    </dialog>
  );
}
