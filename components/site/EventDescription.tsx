import type { ReactNode } from "react";
import { splitUrls } from "@/lib/description/template";
import type { SiteEvent } from "@/lib/public-data";
import { detailsFromText, plainDescription } from "@/lib/site/description";
import { textParagraphs } from "@/lib/site/markdown";
import { BRIGHT_STYLES, toneOf } from "@/lib/site/bright";
import { ToneField } from "./ToneField";

/** Text from the database as text (React escapes it), its web addresses as links. */
function Linked({ children }: { children: string }) {
  return splitUrls(children).map((p, i) =>
    p.url ? (
      <a key={i} href={p.text} target="_blank" rel="noopener noreferrer" className="font-bold text-blue underline underline-offset-4 [overflow-wrap:anywhere]">
        {p.text.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    ) : (
      p.text
    )
  );
}

function Block({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-5 lg:gap-3">
      <h2 id={id} className="display text-[28px] leading-tight text-blue sm:text-[34px] lg:text-[24px]">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * An event's description, laid out by its fields: the introduction large,
 * the plan as a timeline, what to bring as a checklist, the important
 * notes set apart. Events without fields show their published text.
 * The text of the event's pretix page, when there is one, wins (round
 * 2026-12-19): Comms keeps the pretix page current for the students.
 */
export function EventDescription({ event, pretixText = null }: { event: SiteEvent; pretixText?: string | null }) {
  // The pretix text laid out like the app's fields when it has their shape; plain paragraphs otherwise.
  const d = pretixText ? detailsFromText(pretixText) : event.details;
  if (!d) {
    const paragraphs = textParagraphs(pretixText ?? plainDescription(event.description));
    return (
      <Block id="about-event" title="About this event">
        {paragraphs.length ? (
          <div className="flex max-w-[68ch] flex-col gap-4 text-[17px] leading-relaxed lg:text-[18px]">
            {paragraphs.map((p, i) => (
              <p key={i} className="whitespace-pre-line">
                <Linked>{p}</Linked>
              </p>
            ))}
          </div>
        ) : (
          <p className="text-[17px] text-quiet">The description follows soon.</p>
        )}
      </Block>
    );
  }

  const c = BRIGHT_STYLES[event.family ?? "social"];
  return (
    <div className="flex flex-col gap-12 sm:gap-14 lg:gap-7" data-testid="event-description">
      {d.intro.length > 0 && (
        <section aria-label="About this event" className="flex max-w-[34em] flex-col gap-4 text-[20px] leading-relaxed sm:text-[23px] sm:leading-[1.55] lg:gap-3 lg:text-[17px] lg:leading-relaxed">
          {d.intro.map((p, i) => (
            <p key={i}>
              <Linked>{p}</Linked>
            </p>
          ))}
        </section>
      )}

      {d.program.length > 0 && (
        <Block id="plan-title" title="The plan">
          <ol className="flex flex-col">
            {d.program.map((s, i) => (
              <li key={i} className="relative flex gap-5 pb-7 last:pb-0 lg:gap-4 lg:pb-3">
                {i < d.program.length - 1 && <span aria-hidden="true" className="absolute bottom-0 left-[11px] top-6 w-0.5 rounded-full" style={{ background: `${c.color}66` }} />}
                <span aria-hidden="true" className="relative mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full" style={{ background: `${c.color}33` }}>
                  <span className="size-3 rounded-full" style={{ background: c.color }} />
                </span>
                <div className="flex min-w-0 flex-col gap-0.5">
                  {s.when && <span className="text-[15px] font-black uppercase tracking-[0.06em] text-blue">{s.when}</span>}
                  <span className="text-[18px] font-bold leading-snug lg:text-[16px]">
                    <Linked>{s.text}</Linked>
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </Block>
      )}

      {d.bring.length > 0 && (
        <Block id="bring-title" title="Bring along">
          <ul className="grid gap-3 sm:grid-cols-2 lg:gap-2">
            {d.bring.map((b, i) => (
              <li key={i} className="flex items-start gap-3 rounded-[18px] bg-mist p-4 text-[17px] font-bold leading-snug lg:rounded-[14px] lg:px-3 lg:py-2 lg:text-[15px]">
                <svg viewBox="0 0 24 24" width="24" height="24" fill="none" aria-hidden="true" className="shrink-0">
                  <circle cx="12" cy="12" r="12" fill="#2E3192" />
                  <path d="M7 12.5l3.2 3.2L17 9" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="min-w-0">
                  <Linked>{b}</Linked>
                </span>
              </li>
            ))}
          </ul>
        </Block>
      )}

      {(d.important || d.weather) && (
        <section aria-labelledby="important-title" className="flex flex-col gap-4 rounded-[24px] border-2 border-orange bg-orange/[0.08] p-6 sm:p-7 lg:gap-2 lg:p-5">
          <h2 id="important-title" className="display text-[24px] leading-tight text-ink sm:text-[28px] lg:text-[22px]">
            {d.important?.title ?? "Good to know"}
          </h2>
          <ul className="flex flex-col gap-2.5 text-[17px] leading-relaxed lg:gap-1.5 lg:text-[16px]">
            {d.important?.items.map((t, i) => (
              <li key={i} className="flex gap-3">
                <span aria-hidden="true" className="mt-[0.6em] size-2 shrink-0 rounded-full bg-orange" />
                <span className="min-w-0">
                  <Linked>{t}</Linked>
                </span>
              </li>
            ))}
            {d.weather && (
              <li className="flex gap-3">
                <span aria-hidden="true" className="mt-[0.6em] size-2 shrink-0 rounded-full bg-orange" />
                <span>This event depends on the weather. Check our Telegram group or Instagram for updates before you leave.</span>
              </li>
            )}
          </ul>
        </section>
      )}

      {d.links.length > 0 && (
        <Block id="links-title" title="Links">
          <ul className="flex flex-wrap gap-3 lg:gap-2" data-testid="event-links">
            {d.links.map((l, i) => (
              <li key={i} className="min-w-0">
                <a
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-12 items-center gap-2.5 rounded-full border-2 border-blue px-5 py-2 text-[17px] font-bold leading-snug text-blue transition-colors [overflow-wrap:anywhere] hover:bg-blue hover:text-white lg:min-h-11 lg:px-4 lg:text-[15px]"
                >
                  {l.label}
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
                    <path d="M8 16 17 7M9 7h8v8" />
                  </svg>
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </Block>
      )}

      {d.closing && (
        <ToneField as="div" card tone={toneOf(event.family)} className="rounded-[24px] p-7 sm:p-9 lg:p-6">
          <p className="display max-w-[30ch] text-[28px] leading-[1.1] text-blue sm:text-[36px] lg:text-[24px]">We can’t wait to {d.closing}!</p>
          <p className="mt-3 text-[17px] text-quiet">With lots of love, Team ESN MESA</p>
        </ToneField>
      )}
    </div>
  );
}
