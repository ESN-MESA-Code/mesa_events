"use client";

import { useRef, useState } from "react";
import { BookOpenText, X } from "lucide-react";
import { Alert } from "@/components/ui";
import { readDescription } from "@/app/actions/formats";
import { callAction } from "@/lib/clientAction";
import { formatDate } from "@/lib/dates";
import { bullets, coerceFields, descriptionLinks, importantHeading, normalizeHook, paragraph, type DescriptionFields } from "@/lib/description/template";
import { cn } from "@/lib/utils";

type Read = { name: string; fields: DescriptionFields | null; from: string | null };

/** A gap of a series' text, "[fill in: train time]", is no riddle for readers: "(train time)". */
function Words({ children }: { children: string }) {
  return children.split(/(\[fill in:?[^\]]*\])/i).map((x, i) => {
    const gap = x.match(/^\[fill in:?\s*([^\]]*)\]$/i);
    return gap ? (
      <i key={i} className="text-gray-500">
        ({gap[1]!.trim() || "new each time"})
      </i>
    ) : (
      x
    );
  });
}

function List({ title, items }: { title: string; items: string[] }) {
  return items.length ? (
    <section>
      <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
      <ul className="mt-1 list-disc space-y-1 pl-5 marker:text-gray-400">
        {items.map((x, i) => (
          <li key={i}>
            <Words>{x}</Words>
          </li>
        ))}
      </ul>
    </section>
  ) : null;
}

/**
 * What one does at an event (2026-12-27): the text of its series, or the description of its last run, to read from an
 * idea's card. Fetched when it is opened – the texts of all series would make the page heavy.
 */
export function DescriptionPeek({ formatId, eventId, title, className }: { formatId?: string | null; /** The run to fall back on. */ eventId?: string | null; title: string; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [read, setRead] = useState<Read | null>(null);
  const [error, setError] = useState("");
  async function open() {
    dialog.current?.showModal();
    setError("");
    const r = await callAction(() => readDescription({ format_id: formatId ?? null, event_id: eventId ?? null }));
    if (r.ok) setRead({ name: r.data.name || title, from: r.data.from, fields: r.data.fields ? coerceFields(r.data.fields) : null });
    else setError(r.message);
  }
  const f = read?.fields;
  const links = f ? descriptionLinks(f.links) : [];
  return (
    <>
      <button type="button" onClick={open} aria-label={`What happens at ${title}?`} className={cn("inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-esn hover:underline", className)}>
        <BookOpenText className="size-3.5" aria-hidden="true" /> What happens there?
      </button>
      <dialog
        ref={dialog}
        aria-label={`What happens at ${title}`}
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        className="m-auto max-h-[min(85dvh,44rem)] w-[min(94vw,36rem)] rounded-2xl border-0 bg-white p-0 text-left shadow-2xl backdrop:bg-gray-900/40 open:flex open:flex-col"
        data-testid="description-peek"
      >
        <header className="flex items-start gap-3 border-b border-gray-200 px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold text-gray-900 [overflow-wrap:anywhere]">{read?.name ?? title}</h2>
            {f && <p className="text-xs text-gray-500">{read.from ? `As it was on ${formatDate(read.from)}` : "How it usually goes. Date, place and price are new each time."}</p>}
          </div>
          <button type="button" onClick={() => dialog.current?.close()} className="-mr-2 rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-900" aria-label="Close">
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>
        <div className="space-y-4 overflow-y-auto px-5 py-4 text-sm leading-relaxed text-gray-700 [overflow-wrap:anywhere]" aria-live="polite">
          {error ? (
            <Alert tone="error">{error}</Alert>
          ) : !read ? (
            <p className="text-gray-500">Loading …</p>
          ) : !f ? (
            <p className="text-gray-600">Nobody has written a description for it yet.</p>
          ) : (
            <>
              {normalizeHook(f.hook) && (
                <p className="font-semibold text-gray-900">
                  Are you ready for <Words>{normalizeHook(f.hook)}</Words>?
                </p>
              )}
              {paragraph(f.intro) && (
                <p className="whitespace-pre-line">
                  <Words>{paragraph(f.intro)}</Words>
                </p>
              )}
              <List title="The plan" items={bullets(f.program)} />
              <List title="Bring along" items={bullets(f.bring)} />
              <List title={f.importantHeading.trim() ? importantHeading(f).charAt(0) + importantHeading(f).slice(1).toLowerCase() : "Good to know"} items={[...bullets(f.important), ...(f.weather ? ["It depends on the weather."] : [])]} />
              {links.length > 0 && (
                <p className="flex flex-wrap gap-x-4 gap-y-1">
                  {links.map((l, i) => (
                    <a key={i} href={l.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-esn hover:underline">
                      {l.label} ↗
                    </a>
                  ))}
                </p>
              )}
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
