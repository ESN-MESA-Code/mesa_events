"use client";

// Compose a sugar note (spec "Compose (/sugar/new)"): To, For event, the
// message (1–500, counter from 400), the little drawing, Visibility and
// Signature with the help text of the spec, Send sugar → "Sugar sent" and
// back to where the member came from. The same form is a page (phones,
// deep links) and a 560 px dialog over the current page (ComposeModal).
import { callAction } from "@/lib/clientAction";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { sendSugar } from "@/app/actions/sugar";
import { describeError } from "@/components/ActionButton";
import { useFeedback } from "@/components/Feedback";
import { formatShortDate } from "@/lib/dates";
import { drawingForSend, type Stroke } from "@/lib/sugar/drawing";
import { ALT_MAX, composeHelpText, firstName, friendlySendError, MESSAGE_MAX, showCounter, type RecipientRef } from "@/lib/sugar/ui";
import { cn } from "@/lib/utils";
import type { ComposeData } from "@/components/sugar/composeData";
import { DrawingPad } from "@/components/sugar/DrawingPad";
import { RecipientCombobox, recipientOptions } from "@/components/sugar/RecipientCombobox";
import { Segmented } from "@/components/sugar/Segmented";
import { celebrateSend } from "@/components/sugar/celebrate";

const fieldLabel = "mb-1.5 block text-xs font-semibold uppercase tracking-wider text-gray-500";

export function ComposeForm({
  data,
  onCancel,
  onSent,
  onDirtyChange,
  titleId,
  layout,
}: {
  data: ComposeData;
  /** Cancel (top left): the page or dialog decides (asks first when dirty). */
  onCancel: (dirty: boolean) => void;
  onSent: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  titleId: string;
  layout: "page" | "dialog";
}) {
  const router = useRouter();
  const { toast } = useFeedback();
  const options = useMemo(() => recipientOptions(data.recipients), [data.recipients]);
  const [to, setTo] = useState<RecipientRef | null>(data.initialTo);
  const [eventId, setEventId] = useState<string | null>(data.initialEvent);
  const [message, setMessage] = useState("");
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [alt, setAlt] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [anonymous, setAnonymous] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<{ to?: boolean; message?: boolean }>({});
  const [pending, startTransition] = useTransition();
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const messageId = useId();
  const counterId = useId();
  const helpId = useId();
  const altId = useId();

  const recipient = to ? options.find((o) => o.ref.kind === to.kind && o.ref.id === to.id) : undefined;
  // Members by first name, teams by their board name ("IT team").
  const name = recipient ? (recipient.ref.kind === "member" ? firstName(recipient.name) : recipient.name) : "them";
  const dirty = !!message.trim() || strokes.length > 0 || (to?.id ?? null) !== (data.initialTo?.id ?? null) || eventId !== data.initialEvent;

  // The dialog asks before closing an unsaved note (Escape, backdrop).
  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const text = message.trim();
    const miss = { to: !to, message: !text };
    setMissing(miss);
    if (miss.to || miss.message) {
      setError(miss.to ? "Choose who the sugar is for." : "Write a few words.");
      return;
    }
    const drawing = drawingForSend(strokes);
    if (!drawing.ok) {
      setError(drawing.message);
      return;
    }
    startTransition(async () => {
      const r = await callAction(() =>
        sendSugar({
          to,
          message: text,
          isPublic,
          anonymous,
          eventId,
          drawingSvg: drawing.svg,
          drawingAlt: drawing.svg && alt.trim() ? alt.trim() : null,
        })
      );
      if (!r.ok) {
        setError(friendlySendError(describeError(r) ?? "Sending did not work.", recipient ? name : null));
        return;
      }
      celebrateSend(messageRef.current?.getBoundingClientRect() ?? null, isPublic ? "#FBE3F1" : "#E3F5FC");
      toast("Sugar sent");
      onSent();
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} noValidate className={cn("flex min-h-full flex-col bg-[#F6F3EE] text-gray-900", layout === "dialog" ? "lg:min-h-0" : "")} data-testid="compose">
      <div className="sticky top-0 z-10 grid grid-cols-[1fr_auto_1fr] items-center bg-[#F6F3EE] px-4 pb-2 pt-3">
        <button type="button" onClick={() => onCancel(dirty)} className="justify-self-start rounded-md px-1 py-2.5 text-[15px] text-gray-500 hover:text-gray-900">
          Cancel
        </button>
        <h1 id={titleId} className="text-lg font-bold">
          New sugar
        </h1>
        <span />
      </div>

      <div className="flex flex-1 flex-col gap-5 px-4 pb-4 pt-2">
        <div className="space-y-2">
          <RecipientCombobox options={options} value={to} onChange={setTo} invalid={missing.to && !to} />
          {data.events.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs" role="group" aria-label="For event (optional)">
              <span className="py-1 pr-1 text-gray-500">For event:</span>
              {data.events.map((ev) => {
                const on = eventId === ev.id;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setEventId(on ? null : ev.id)}
                    title={formatShortDate(ev.starts_at)}
                    className={cn(
                      "min-h-8 rounded-full border px-2.5 py-1 font-medium transition-colors",
                      on ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-900 hover:border-gray-900"
                    )}
                  >
                    {ev.title}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div>
          <label htmlFor={messageId} className={fieldLabel}>
            Your message
          </label>
          <textarea
            ref={messageRef}
            id={messageId}
            value={message}
            onChange={(e) => setMessage(e.target.value.slice(0, MESSAGE_MAX))}
            maxLength={MESSAGE_MAX}
            rows={4}
            required
            aria-invalid={(missing.message && !message.trim()) || undefined}
            aria-describedby={showCounter(message.length) ? counterId : undefined}
            placeholder="What did they do that made a difference?"
            className={cn(
              "block w-full resize-none rounded-xl border bg-white p-3 text-[15px] leading-snug text-gray-900 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-ring",
              missing.message && !message.trim() ? "border-red-400" : "border-gray-200"
            )}
            data-testid="compose-message"
          />
          {showCounter(message.length) && (
            <p id={counterId} className={cn("mt-1 text-right text-xs tabular-nums", message.length >= MESSAGE_MAX ? "font-semibold text-[#B0006A]" : "text-gray-500")} aria-live="polite">
              {message.length} / {MESSAGE_MAX}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <DrawingPad strokes={strokes} onChange={setStrokes} />
          {strokes.length > 0 && (
            <div>
              <label htmlFor={altId} className="mb-1 block text-xs font-medium text-gray-500">
                Describe your drawing (optional)
              </label>
              <input
                id={altId}
                value={alt}
                onChange={(e) => setAlt(e.target.value.slice(0, ALT_MAX))}
                maxLength={ALT_MAX}
                placeholder="A heart and a little sun"
                className="block w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          )}
        </div>

        <div className="space-y-2">
          <Segmented
            label="Visibility"
            value={isPublic ? "public" : "private"}
            onChange={(v) => setIsPublic(v === "public")}
            options={[
              { value: "public", label: "Public on board", testId: "visibility-public" },
              { value: "private", label: `Private to ${name}`, testId: "visibility-private" },
            ]}
          />
          <Segmented
            label="Signature"
            value={anonymous ? "anonymous" : "signed"}
            onChange={(v) => setAnonymous(v === "anonymous")}
            options={[
              { value: "signed", label: `Sign as ${data.viewerFirstName}`, testId: "signature-signed" },
              { value: "anonymous", label: "Anonymous", testId: "signature-anonymous" },
            ]}
          />
          <p id={helpId} className="min-h-9 text-xs leading-snug text-gray-500" aria-live="polite" data-testid="compose-help">
            {composeHelpText(isPublic, anonymous, recipient ? name : null)}
          </p>
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" data-testid="compose-error">
            {error}
          </p>
        )}
      </div>

      {/* On the page, phones keep the tab bar below: the button stays above it. */}
      <div
        className={cn(
          "sticky z-10 bg-[#F6F3EE] px-4 pt-2",
          layout === "dialog" ? "bottom-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:pb-4" : "bottom-[calc(4rem+env(safe-area-inset-bottom))] pb-3 lg:bottom-0"
        )}
      >
        <button
          type="submit"
          disabled={pending}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#D6007F] px-4 py-4 text-base font-semibold text-white shadow-sm hover:bg-[#B8006D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900 disabled:opacity-60"
          data-testid="send-sugar"
        >
          <Send className="h-[18px] w-[18px]" aria-hidden="true" />
          {pending ? "Sending…" : "Send sugar"}
        </button>
      </div>
    </form>
  );
}
