"use client";

// The compose form as a page (/sugar/new loaded directly: full screen on
// phones, a centred 560 px card on wide screens) and as a dialog over the
// current page (the intercepted route app/(internal)/(app)/@modal/(.)sugar/new:
// full screen on phones, 560 px wide from 1024 px). Escape, the backdrop and
// Cancel ask first when the note is not sent ("unsaved note", the app's
// confirm dialog). Afterwards: back to where the member came from.
import { useCallback, useEffect, useId, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useFeedback } from "@/components/Feedback";
import { ComposeForm } from "@/components/sugar/ComposeForm";
import type { ComposeData } from "@/components/sugar/composeData";

const DISCARD = {
  title: "Discard this note?",
  body: "Your sugar is not sent yet. If you leave now, it is gone.",
  confirmLabel: "Discard",
  cancelLabel: "Keep writing",
  danger: true,
} as const;

/** Back to the previous page, or the board when there is none (a link opened in a new tab). */
function useLeave() {
  const router = useRouter();
  return useCallback(() => {
    if (window.history.length > 1 && document.referrer.startsWith(window.location.origin)) router.back();
    else router.push("/sugar");
  }, [router]);
}

export function ComposePage({ data }: { data: ComposeData }) {
  const { confirm } = useFeedback();
  const leave = useLeave();
  const titleId = useId();
  return (
    <div className="-mx-3 -my-6 sm:-mx-4 sm:-my-8 lg:mx-auto lg:my-0 lg:max-w-[560px]">
      <section aria-labelledby={titleId} className="min-h-[calc(100dvh-3.5rem-4rem)] bg-[#F6F3EE] lg:min-h-0 lg:overflow-hidden lg:rounded-2xl lg:border lg:border-[#E2DDE8] lg:shadow-sm">
        <ComposeForm
          data={data}
          titleId={titleId}
          layout="page"
          onCancel={async (dirty) => {
            if (!dirty || (await confirm(DISCARD))) leave();
          }}
          onSent={leave}
        />
      </section>
    </div>
  );
}

/**
 * The slot keeps its last page after a link elsewhere (no catch-all in
 * @modal: it would clash with the pages outside the member area under
 * strict route matching), so the dialog shows only while the address is
 * /sugar/new.
 */
export function ComposeModal({ data }: { data: ComposeData }) {
  const pathname = usePathname();
  return pathname === "/sugar/new" ? <ComposeDialog data={data} /> : null;
}

function ComposeDialog({ data }: { data: ComposeData }) {
  const router = useRouter();
  const { confirm } = useFeedback();
  const ref = useRef<HTMLDialogElement>(null);
  const dirty = useRef(false);
  const asking = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    // The page under the dialog does not scroll.
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = before;
    };
  }, []);

  const close = useCallback(async () => {
    if (asking.current) return;
    if (dirty.current) {
      asking.current = true;
      const ok = await confirm(DISCARD);
      asking.current = false;
      if (!ok) return;
    }
    router.back();
  }, [confirm, router]);

  const onDirtyChange = useCallback((d: boolean) => {
    dirty.current = d;
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto bg-[#F6F3EE] p-0 backdrop:bg-[#1D1B3A]/50 lg:m-auto lg:h-auto lg:max-h-[min(92dvh,56rem)] lg:w-[560px] lg:rounded-2xl lg:shadow-2xl"
      onCancel={(e) => {
        e.preventDefault();
        void close();
      }}
      onClick={(e) => {
        // A click on the backdrop (the dialog element itself, outside its content).
        if (e.target === e.currentTarget) void close();
      }}
      data-testid="compose-dialog"
    >
      <ComposeForm data={data} titleId={titleId} layout="dialog" onCancel={() => void close()} onSent={() => router.back()} onDirtyChange={onDirtyChange} />
    </dialog>
  );
}
