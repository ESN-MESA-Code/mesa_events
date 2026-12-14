"use client";

// Show mode's slides on the 1920 × 1080 stage (spec "The loop"): title,
// numbers (count-ups) and countries, the Quilt stitching in week by week
// with a slow Ken Burns move, one sugar note at a time with its drawing's
// strokes replayed, event spotlights, the Constellation playing the
// semester, and the closing slide with upcoming events and QR codes. Text
// at least 28 px (names, meta) and 44 px (note text). Names and notes come
// from show_data() for the chosen audience as they are – nothing is added.
// prefers-reduced-motion: final states, no motion (together.module.css).
import { useEffect, useMemo, useState } from "react";
import { Heart } from "lucide-react";
import { FAMILIES, FAMILY_STYLES, NOTE_TINTS, familyStyle } from "@/lib/appreciation/colors";
import { buildQuilt, dateRangeLabel, moreLabel, nameChips } from "@/lib/together/quilt";
import { buildSky, skyInputs } from "@/lib/together/sky";
import { countrySlide } from "@/lib/together/show";
import { parseDrawing } from "@/lib/together/drawing";
import { svgDataUrl } from "@/lib/sugar/svg";
import type { ShowData, ShowNote } from "@/lib/together/load";
import { SkyView } from "@/components/together/SkyView";
import { useReducedMotion } from "@/components/together/useReducedMotion";
import css from "@/components/together/together.module.css";
import { cn } from "@/lib/utils";

const fmt = (n: number) => n.toLocaleString("en-GB");

/** A number counting up from 0 (instant with reduced motion). */
function CountUp({ value, delay = 0, ms = 1400 }: { value: number; delay?: number; ms?: number }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(reduced ? value : 0);
  useEffect(() => {
    if (reduced) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reduced motion: the final number at once.
      setShown(value);
      return;
    }
    let raf = 0;
    const t0 = performance.now() + delay;
    const frame = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - t0) / ms));
      setShown(Math.round(value * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [value, delay, ms, reduced]);
  return <span className="tabular-nums">{fmt(shown)}</span>;
}

export function TitleSlide({ data }: { data: ShowData }) {
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-7 px-40 py-36">
      <div className="flex gap-3.5" aria-hidden>
        {FAMILIES.map((f, i) => (
          <span key={f} className={cn("size-16 rounded-[14px]", css.pop)} style={{ background: FAMILY_STYLES[f].color, animationDelay: `${i * 120}ms` }} />
        ))}
      </div>
      <p className={cn("text-[36px] font-semibold uppercase tracking-[.12em] text-[#9FE3FB]", css.fadeUp)} style={{ animationDelay: "500ms" }}>
        ESN MESA · {data.semester.label}
      </p>
      <h1 className={cn("text-[176px] font-bold leading-none", css.fadeUp)} style={{ animationDelay: "750ms" }}>
        Made together.
      </h1>
      <p className={cn("text-[40px] text-[#DCD9EA]", css.fadeUp)} style={{ animationDelay: "1100ms" }}>
        Everyone who organised, helped and said thank you.
      </p>
    </div>
  );
}

const WINDOW_TITLE = { two_weeks: "The last two weeks", four_weeks: "The last four weeks", semester: "This semester, so far" } as const;

export function NumbersSlide({ data }: { data: ShowData }) {
  const t = data.totals;
  const items: { value: number; label: string; sub?: string; color: string }[] = [
    { value: t.events, label: "events", color: "#EC008C" },
    { value: t.volunteers, label: "volunteers", color: "#00AEEF" },
    { value: t.checkins, label: "check-ins", sub: `about ${fmt(t.attendees_approx)} different people`, color: "#7AC143" },
    { value: t.countries, label: "countries", color: "#F47B20" },
    { value: t.notes, label: "sugar notes", color: "#A9A6F5" },
  ];
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-14 px-40 pb-48 pt-24">
      <p className={cn("text-[44px] font-semibold text-[#DCD9EA]", css.fadeUp)}>{WINDOW_TITLE[data.time_window]}</p>
      <div className="grid grid-cols-6 gap-x-20 gap-y-14">
        {items.map((it, i) => (
          <div key={it.label} className={cn("flex flex-col gap-3 border-t-8 pt-6", i < 3 ? "col-span-2" : "col-span-3", css.fadeUp)} style={{ borderColor: it.color, animationDelay: `${150 + i * 140}ms` }}>
            <div className="flex items-baseline gap-6">
              <span className="text-[140px] font-bold leading-none">
                <CountUp value={it.value} delay={200 + i * 140} />
              </span>
              <span className="text-[40px] text-[#DCD9EA]">{it.label}</span>
            </div>
            {it.sub && <span className="text-[30px] text-[#B9B5CC]">{it.sub}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CountriesSlide({ data, names }: { data: ShowData; names: Record<string, string> }) {
  const { shown, more, total } = countrySlide(data.country_totals);
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-14 px-40 pb-48 pt-24">
      <h2 className={cn("text-[104px] font-bold leading-[1.02]", css.fadeUp)}>
        People from <span className="text-[#00AEEF]">{total} countries</span> came to our events.
      </h2>
      <ul className="flex flex-wrap gap-[18px]">
        {shown.map((c, i) => (
          <li key={c.code} className={cn("flex items-baseline gap-3.5 rounded-full bg-[#211E4D] px-7 py-3.5 text-[34px] font-semibold", css.pop)} style={{ animationDelay: `${400 + i * 90}ms` }}>
            {names[c.code] ?? c.code}
            <span className="text-[28px] font-medium text-[#9FE3FB]">{fmt(c.total)}</span>
          </li>
        ))}
        {more > 0 && (
          <li className={cn("flex items-center rounded-full border-2 border-dashed border-[#4A4778] px-7 py-3.5 text-[34px] text-[#DCD9EA]", css.pop)} style={{ animationDelay: `${400 + shown.length * 90}ms` }}>
            and {more} more {more === 1 ? "country" : "countries"}
          </li>
        )}
      </ul>
    </div>
  );
}

export function QuiltSlide({ data, seconds }: { data: ShowData; seconds: number }) {
  const layout = useMemo(
    () =>
      buildQuilt({
        semester: data.semester,
        events: data.quilt.map((q) => ({ id: q.event_id, title: q.title, slug: "", starts_at: q.starts_at, week: q.week, family: q.family, category: q.category, checkins: q.checkins, countries: 0, contributors: q.contributors, top_note: null })),
      }),
    [data]
  );
  const lastWeek = Math.min(layout.weeks.length, Math.max(data.semester.current_week + 1, ...layout.patches.map((p) => p.week)));
  const weeks = layout.weeks.slice(0, lastWeek);
  const perWeek = (seconds * 1000 * 0.55) / Math.max(weeks.length, 1);
  const latest = layout.latest;
  const colW = Math.min(150, (1600 - (weeks.length - 1) * 12) / Math.max(weeks.length, 1));
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div className={cn("absolute inset-0 flex flex-col gap-8 px-40 pb-44 pt-24", css.kenBurns)} style={{ "--kb": `${seconds}s` } as React.CSSProperties}>
        <div className="flex flex-col gap-4 pr-[520px]">
          <div>
            <p className="text-[28px] font-semibold uppercase tracking-[.1em] text-[#9FE3FB]">{data.semester.label}</p>
            <h2 className="text-[72px] font-bold leading-tight">Stitched together</h2>
          </div>
          <ul className="flex flex-wrap gap-x-6 gap-y-2 pb-3 text-[28px] text-[#DCD9EA]" aria-label="Legend">
            {FAMILIES.map((f) => (
              <li key={f} className="flex items-center gap-2.5">
                <span aria-hidden className="size-6 rounded-md" style={{ background: FAMILY_STYLES[f].color }} />
                {FAMILY_STYLES[f].label}
              </li>
            ))}
          </ul>
        </div>
        <ol className="flex min-h-0 flex-1 gap-3">
          {weeks.map((w, wi) => (
            <li key={w.week} className="flex shrink-0 flex-col gap-3" style={{ width: colW }}>
              <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
                {w.patches.map((p, i) => {
                  // A busy week (5+ events) gets one-line patches so its column still fits.
                  const compact = w.patches.length > 4;
                  const st = familyStyle(p.family);
                  const isLatest = p.id === latest?.id;
                  return (
                    <div
                      key={p.id}
                      className={cn("relative flex shrink-0 flex-col overflow-hidden rounded-2xl", compact ? "gap-1.5 px-3 py-2" : "gap-2.5 p-3", css.stitched, isLatest && "outline-4 -outline-offset-4 outline-white")}
                      style={{ background: st.color, color: st.text, "--delay": `${wi * perWeek + i * 90}ms` } as React.CSSProperties}
                    >
                      <span className={cn("relative font-semibold leading-tight hyphens-auto break-words", compact ? "line-clamp-1" : "line-clamp-3", colW >= 140 ? "text-[26px]" : "text-[20px]")}>{p.title}</span>
                      <span className="relative flex flex-wrap gap-1.5" aria-hidden>
                        {p.oc.map((_, j) => (
                          <span key={`o${j}`} className="size-4 rounded-full" style={{ background: st.text }} />
                        ))}
                        {p.helpers.map((_, j) => (
                          <span key={`h${j}`} className="size-4 rounded-full border-[3px]" style={{ borderColor: st.text }} />
                        ))}
                      </span>
                    </div>
                  );
                })}
              </div>
              <span className={cn("border-t-2 pt-2 text-[28px]", w.current ? "border-[#9FE3FB] font-semibold text-[#9FE3FB]" : "border-[#3A3760] text-[#B9B5CC]")}>
                {w.current ? "Today" : (w.monthLabel ?? " ")}
              </span>
            </li>
          ))}
        </ol>
      </div>
      {latest && (
        <div className={cn("absolute right-40 top-20 w-[480px] rounded-3xl bg-white px-8 py-5 text-[#1D1B3A] shadow-2xl", css.fadeUp)} style={{ animationDelay: `${seconds * 1000 * 0.62}ms` }}>
          <p className="text-[28px] font-semibold text-[#5E5A72]">Latest patch</p>
          <p className="text-[44px] font-bold leading-tight">{latest.title}</p>
          <p className="text-[28px] text-[#5E5A72]">{latest.dateLabel}</p>
        </div>
      )}
    </div>
  );
}

function Drawing({ svg, alt }: { svg: string; alt: string | null }) {
  const parsed = useMemo(() => parseDrawing(svg), [svg]);
  if (!parsed) {
    // eslint-disable-next-line @next/next/no-img-element -- a data: URL of a sanitised drawing.
    return <img src={svgDataUrl(svg)} alt={alt ?? ""} className="w-full" />;
  }
  return (
    <svg viewBox={`0 0 ${parsed.width} ${parsed.height}`} className="w-full" role={alt ? "img" : undefined} aria-label={alt ?? undefined} aria-hidden={alt ? undefined : true}>
      {parsed.paths.map((p, i) => (
        <path
          key={i}
          d={p.d}
          fill={p.fill}
          stroke={p.stroke === "none" ? p.fill : p.stroke}
          strokeWidth={p.stroke === "none" ? 1.5 : p.width}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={1}
          className={cn(css.strokeReplay, p.fill !== "none" && css.fillIn)}
          style={{ "--sdelay": `${500 + i * 160}ms`, "--sd": "900ms", "--fdelay": `${1200 + i * 160}ms` } as React.CSSProperties}
        />
      ))}
    </svg>
  );
}

export function NoteSlide({ note, index }: { note: ShowNote; index: number }) {
  const tint = NOTE_TINTS[index % NOTE_TINTS.length];
  const size = note.body.length <= 110 ? "text-[72px]" : note.body.length <= 190 ? "text-[60px]" : "text-[50px]";
  return (
    <div className="absolute inset-0 flex items-center gap-24 px-40 pb-44 pt-28">
      <div className={cn("flex min-w-0 flex-1 flex-col gap-9 rounded-[40px] px-[72px] py-16 text-[#1D1B3A]", css.fadeUp)} style={{ background: tint }}>
        <p className="text-[32px] font-semibold text-[#5E5A72]">
          {note.author_label}
          {note.recipient_label ? ` → ${note.recipient_label}` : ""}
        </p>
        <p className={cn("font-medium leading-[1.25] [overflow-wrap:anywhere]", size)}>“{note.body}”</p>
        <div className="flex flex-wrap items-center gap-6">
          {note.event_title && <span className="rounded-full bg-white px-6 py-2.5 text-[28px] font-semibold">{note.event_title}</span>}
          {note.source === "participant" && <span className="rounded-full border-2 border-[#1D1B3A]/20 px-6 py-2 text-[28px] font-semibold">Event participant</span>}
          {note.hearts > 0 && (
            <span className="flex items-center gap-2.5 text-[32px] font-semibold">
              <Heart className="size-9 text-[#EC008C]" fill="currentColor" aria-hidden />
              {note.hearts}
            </span>
          )}
        </div>
      </div>
      {note.drawing_svg ? (
        <div className="flex w-[460px] shrink-0 flex-col items-center gap-6">
          <div className="w-full rounded-[32px] bg-white p-6">
            <Drawing svg={note.drawing_svg} alt={note.drawing_alt} />
          </div>
          <p className="text-[28px] text-[#B9B5CC]">Drawn by the author</p>
        </div>
      ) : (
        <div aria-hidden className={cn("w-[340px] shrink-0 text-[420px] font-bold leading-none", css.pop)} style={{ color: tint, animationDelay: "300ms" }}>
          ”
        </div>
      )}
    </div>
  );
}

function StageChips({ people, role }: { people: ShowData["spotlight"][number]["contributors"]; role: "oc" | "helper" }) {
  const { names, more } = nameChips(people.filter((p) => p.role === role));
  if (!names.length && !more) return null;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[28px] font-semibold uppercase tracking-[.08em] text-[#9FE3FB]">{role === "oc" ? "Organised by" : "Helped by"}</p>
      <ul className="flex flex-wrap gap-3.5">
        {names.map((n, i) => (
          <li
            key={`${n}-${i}`}
            className={cn("rounded-full", role === "oc" ? "bg-white px-7 py-3 text-[36px] font-semibold text-[#1D1B3A]" : "border-2 border-[#4A4778] px-6 py-2.5 text-[32px]", css.pop)}
            style={{ animationDelay: `${600 + i * 110}ms` }}
          >
            {n}
          </li>
        ))}
        {more > 0 && <li className="rounded-full border-2 border-dashed border-[#4A4778] px-6 py-2.5 text-[32px] text-[#DCD9EA]">{moreLabel(more, role)}</li>}
      </ul>
    </div>
  );
}

export function SpotlightSlide({ event }: { event: ShowData["spotlight"][number] }) {
  const st = familyStyle(event.family);
  return (
    <div className="absolute inset-0 grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] items-center gap-24 px-40 pb-44 pt-28">
      <div className="flex flex-col gap-8">
        <span className={cn("self-start rounded-full px-7 py-2.5 text-[30px] font-semibold", css.pop)} style={{ background: st.color, color: st.text }}>
          {st.label} · {dateRangeLabel(event.starts_at, null)}
        </span>
        <h2 className={cn("text-[112px] font-bold leading-[1.02]", css.fadeUp)} style={{ animationDelay: "200ms" }}>
          {event.title}
        </h2>
        <StageChips people={event.contributors} role="oc" />
        <StageChips people={event.contributors} role="helper" />
      </div>
      {event.thank_you ? (
        <figure className={cn("flex flex-col gap-6 rounded-[40px] bg-[#FBE3F1] p-14 text-[#1D1B3A]", css.fadeUp)} style={{ animationDelay: "900ms" }}>
          <figcaption className="text-[28px] font-semibold text-[#B0006A]">A participant said</figcaption>
          <blockquote className="text-[52px] font-medium leading-[1.25]">“{event.thank_you.body}”</blockquote>
          <p className="text-[28px] text-[#5E5A72]">{event.thank_you.author_label}</p>
        </figure>
      ) : (
        <div aria-hidden className="grid grid-cols-3 gap-5 opacity-90">
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} className={cn("aspect-square rounded-3xl", css.pop)} style={{ background: i === 4 ? st.color : "#211E4D", animationDelay: `${300 + i * 80}ms` }} />
          ))}
        </div>
      )}
    </div>
  );
}

export function ConstellationSlide({ data, seconds }: { data: ShowData; seconds: number }) {
  const sky = useMemo(
    () => buildSky(skyInputs(data.quilt.map((q) => ({ id: q.event_id, title: q.title, week: q.week, family: q.family, checkins: q.checkins, contributors: q.contributors })))),
    [data]
  );
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div className={cn("absolute inset-0 flex flex-col gap-6 px-32 pb-44 pt-20", css.kenBurns)} style={{ "--kb": `${seconds}s` } as React.CSSProperties}>
        <div>
          <p className="text-[28px] font-semibold uppercase tracking-[.1em] text-[#9FE3FB]">{data.semester.label}</p>
          <h2 className="text-[72px] font-bold leading-tight">Our sky this semester</h2>
        </div>
        <div className="min-h-0 flex-1">
          <SkyView sky={sky} semester={data.semester.id} lastWeek={data.semester.current_week} stage playFor={seconds * 1000} />
        </div>
      </div>
    </div>
  );
}

export function ClosingSlide({ data, qr }: { data: ShowData; qr: { feedback: string; events: string; feedbackUrl: string; eventsUrl: string } }) {
  return (
    <div className="absolute inset-0 grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-center gap-24 px-40 pb-44 pt-28">
      <div className="flex flex-col gap-9">
        <h2 className={cn("text-[96px] font-bold", css.fadeUp)}>Coming up</h2>
        {data.upcoming.length ? (
          <ul className="flex flex-col gap-5">
            {data.upcoming.map((u, i) => {
              const st = familyStyle(u.family);
              const d = new Date(u.starts_at);
              return (
                <li key={`${u.slug}-${i}`} className={cn("flex items-center gap-7 rounded-3xl bg-[#211E4D] px-7 py-6", css.fadeUp)} style={{ animationDelay: `${250 + i * 160}ms` }}>
                  <span className="flex size-[104px] shrink-0 flex-col items-center justify-center rounded-[20px] text-[44px] font-bold leading-none" style={{ background: st.color, color: st.text }}>
                    {d.toLocaleString("en-GB", { day: "numeric", timeZone: "Europe/Berlin" })}
                    <span className="mt-1 text-[22px] font-semibold uppercase">{d.toLocaleString("en-GB", { month: "short", timeZone: "Europe/Berlin" })}</span>
                  </span>
                  <span className="text-[44px] font-semibold leading-tight">{u.title}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-[44px] text-[#DCD9EA]">New events are being planned. Watch our channels!</p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-10">
        {[
          { src: qr.feedback, label: "How was your last event?", url: qr.feedbackUrl },
          { src: qr.events, label: "Sign up for the next one", url: qr.eventsUrl },
        ].map((q, i) => (
          <figure key={q.label} className={cn("flex flex-col items-center gap-5", css.pop)} style={{ animationDelay: `${500 + i * 200}ms` }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a QR code as a data: URL */}
            <img src={q.src} alt={`QR code: ${q.url}`} className="aspect-square w-full rounded-[28px] bg-white p-5" />
            <figcaption className="text-center text-[32px] font-semibold leading-tight">
              {q.label}
              <span className="mt-1 block text-[28px] font-normal text-[#B9B5CC]">{q.url}</span>
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
