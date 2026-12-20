"use client";

// "Feedback" in the header (round 2026-12-20): any member tells IT what they
// wish the app did differently, or what does not work. A quiet icon button
// beside the profile – always in the same place, never in the way of a
// page's own flow – that opens a small dialog. The page they are on is sent
// along (shown in the dialog, so nothing is sent unseen); IT reads it all on
// the Admin page.
import { useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Bug, Lightbulb, MessageSquarePlus, X } from "lucide-react";
import { Button, Label, Textarea } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { sendAppFeedback } from "@/app/actions/appFeedback";
import { cn } from "@/lib/utils";

const KINDS = [
  { id: "idea", label: "Idea or wish", icon: Lightbulb, placeholder: "What would make the app better for you? A feature, a change, something that is hard to find…" },
  { id: "problem", label: "Something's not working", icon: Bug, placeholder: "What did you try, and what happened instead?" },
] as const;

export function AppFeedbackButton() {
  const dialog = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const [kind, setKind] = useState<(typeof KINDS)[number]["id"]>("idea");
  const [message, setMessage] = useState("");
  const [page, setPage] = useState("");
  const { run, pending, error, setError } = useAction();

  const open = () => {
    // The page as the member sees it, query included (which month, which tab).
    setPage(`${window.location.pathname}${window.location.search}`);
    setError(null);
    dialog.current?.showModal();
  };
  const close = () => dialog.current?.close();
  const send = () =>
    run(sendAppFeedback, { kind, message, page }, () => {
      setMessage("");
      setKind("idea");
      close();
    }, "Thanks! Your feedback went to the IT team.");

  const current = KINDS.find((k) => k.id === kind)!;
  return (
    <>
      <button
        type="button"
        onClick={open}
        className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-white/75 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        aria-haspopup="dialog"
        title="Send feedback about the app"
        data-testid="app-feedback-button"
      >
        <MessageSquarePlus className="h-[18px] w-[18px]" aria-hidden="true" />
        <span className="hidden xl:inline">Feedback</span>
        <span className="sr-only xl:hidden">Feedback</span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="app-feedback-title"
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl border border-gray-200 bg-white p-0 text-gray-900 shadow-2xl backdrop:bg-gray-950/40 backdrop:backdrop-blur-[2px]"
        onClick={(e) => e.target === dialog.current && close()}
        data-testid="app-feedback-dialog"
      >
        <form
          method="dialog"
          className="space-y-4 p-5 sm:p-6"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-esn/[0.07] text-esn" aria-hidden="true">
              <MessageSquarePlus className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="app-feedback-title" className="text-lg font-bold tracking-tight">
                Feedback on the app
              </h2>
              <p className="text-sm text-gray-500">Wishes, ideas and problems go straight to the IT team.</p>
            </div>
            <button type="button" onClick={close} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="Close">
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="What is it about?">
            {KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                role="radio"
                aria-checked={kind === k.id}
                onClick={() => setKind(k.id)}
                className={cn(
                  "flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-colors",
                  kind === k.id ? "border-esn/40 bg-esn/[0.05] text-esn" : "border-gray-200 text-gray-700 hover:bg-gray-50"
                )}
                data-testid={`app-feedback-kind-${k.id}`}
              >
                <k.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {k.label}
              </button>
            ))}
          </div>

          <div>
            <Label htmlFor="app-feedback-message">Your message</Label>
            <Textarea
              id="app-feedback-message"
              rows={5}
              maxLength={2000}
              placeholder={current.placeholder}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required
              data-testid="app-feedback-message"
            />
          </div>

          <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-500">
            Sent with your name, your position and this page: <span className="font-medium text-gray-700 [overflow-wrap:anywhere]">{page || pathname}</span>
          </p>

          {error && (
            <p className="text-sm text-red-700" role="alert">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !message.trim()} data-testid="app-feedback-send">
              {pending ? "Sending…" : "Send feedback"}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
