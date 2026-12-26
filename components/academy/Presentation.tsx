"use client";

// Operation MESA's presentation mode (lib/academy/presentation.ts): the
// slides for the projector and the facilitator's presenter view. The two
// windows on the facilitator's laptop share the position through the
// browser's storage – no server, nothing to break between workshops.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Expand, Gift, MonitorPlay, RotateCcw, Sparkles, Timer, UserCog, X } from "lucide-react";
import { figtree } from "@/components/fonts";
import { BigPicture } from "@/components/academy/BigPicture";
import { PHASES } from "@/lib/academy/bigPicture";
import { STAGES, TOTAL_MINUTES, missionNumber, move, stageAt, type Position } from "@/lib/academy/presentation";
import { SURPRISE_CHALLENGES } from "@/lib/academy/workshop";
import { Button, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";

// ── The shared state ────────────────────────────────────────────────────

interface Show extends Position {
  /** When the current stage started (ms) – the clock. */
  since: number;
  challenge: { index: number; answer: boolean } | null;
}

const KEY = "mesa-academy-presentation";
const START: Show = { stage: 0, step: 0, since: 0, challenge: null };

function read(): Show {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Show> | null;
    if (!v || typeof v.stage !== "number") return START;
    return { ...START, ...v, stage: Math.max(0, Math.min(STAGES.length - 1, v.stage)) };
  } catch {
    return START;
  }
}

// useSyncExternalStore needs the same object while nothing changed.
let cached: { raw: string | null; show: Show } = { raw: null, show: START };
function snapshot(): Show {
  const raw = localStorage.getItem(KEY);
  if (raw !== cached.raw) cached = { raw, show: read() };
  return cached.show;
}
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  // The other window's changes arrive as storage events.
  const onStorage = (e: StorageEvent) => e.key === KEY && fn();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}
function write(next: Show) {
  localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((fn) => fn());
}

function useShow() {
  const show = useSyncExternalStore(subscribe, snapshot, () => START);
  const go = useCallback((dir: 1 | -1) => {
    const now = snapshot();
    const to = move(now, dir);
    if (!to) return;
    write({ ...now, ...to, since: to.stage !== now.stage ? Date.now() : now.since, challenge: null });
  }, []);
  const jump = useCallback((stage: number) => write({ ...snapshot(), stage, step: 0, since: Date.now(), challenge: null }), []);
  const setChallenge = useCallback((challenge: Show["challenge"]) => write({ ...snapshot(), challenge }), []);
  const restart = useCallback(() => write({ ...START, since: Date.now() }), []);
  return { show, go, jump, setChallenge, restart };
}

/** ← → (and a clicker's Page Up/Down) move; F toggles full screen. */
function useKeys(go: (dir: 1 | -1) => void, fullscreen: boolean) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return;
      if (["ArrowRight", "PageDown"].includes(e.key) || (fullscreen && e.key === " ")) {
        e.preventDefault();
        go(1);
      } else if (["ArrowLeft", "PageUp"].includes(e.key)) {
        e.preventDefault();
        go(-1);
      } else if (fullscreen && (e.key === "f" || e.key === "F")) {
        toggleFullscreen();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, fullscreen]);
}

function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen?.();
}

function useNow() {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function StageClock({ show, className }: { show: Show; className?: string }) {
  const now = useNow();
  const stage = stageAt(show.stage);
  const secs = show.since && now ? Math.max(0, Math.floor((now - show.since) / 1000)) : 0;
  const over = stage.minutes > 0 && secs > stage.minutes * 60;
  return (
    <span className={cn("inline-flex items-center gap-1.5 tabular-nums", over && "text-[#F7B567]", className)} aria-label={`Time in this part: ${clock(secs)}${stage.minutes ? ` of ${stage.minutes} minutes` : ""}`}>
      <Timer className="h-[1em] w-[1em]" aria-hidden="true" />
      {clock(secs)}
      {stage.minutes > 0 && <span className="opacity-70">/ {stage.minutes}:00</span>}
    </span>
  );
}

// ── The slide ───────────────────────────────────────────────────────────

/** Shrinks its content to fit the box (never grows it): the big picture on any projector. */
function Fit({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const b = box.current;
    const c = inner.current;
    if (!b || !c) return;
    const fit = () => setScale(Math.min(1, b.clientWidth / c.scrollWidth, b.clientHeight / c.scrollHeight));
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    ro.observe(c);
    fit();
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className="relative h-full w-full overflow-hidden">
      <div ref={inner} className="absolute left-1/2 top-0 w-[1400px] origin-top" style={{ transform: `translateX(-50%) scale(${scale})` }}>
        {children}
      </div>
    </div>
  );
}

export interface SlideLinks {
  /** Where the room signs in (the site this runs on). */
  siteUrl: string;
  academyUrl: string;
  academyQr: string;
  /** Where the room signs in: the practice accounts on staging. */
  joinUrl: string;
  joinQr: string;
}

function Qr({ svg, url, size }: { svg: string; url: string; size: string }) {
  return (
    <div
      className="rounded-[1.5cqw] bg-white p-[1.5cqw]"
      role="img"
      aria-label={`QR code for ${url}`}
      // The SVG is made on the server from the site's own address (qrcode).
      dangerouslySetInnerHTML={{ __html: svg.replace("<svg", `<svg style="width:${size};height:${size};display:block"`) }}
    />
  );
}

/** The ESN colours of the pretzel (design/README.md), for the slides' edge. */
const ESN_COLOURS = ["#00AEEF", "#7AC143", "#EC008C", "#F47B20"];

/**
 * The ESN MESA mark for the slides: the app's brand mark (components/BrandMark.tsx –
 * the pretzel and "ESN MESA" in Figtree), sized in container units so it scales
 * with the slide. `size` is the pretzel's height in cqw.
 */
function SlideBrand({ size, product }: { size: number; product?: string }) {
  return (
    <span className="inline-flex items-center" style={{ gap: `${size * 0.35}cqw` }}>
      <Image src="/pretzel.svg" alt="" width={2200} height={1823} className="w-auto shrink-0" style={{ height: `${size}cqw` }} />
      <span className={cn(figtree.className, "whitespace-nowrap leading-none tracking-[0.03em] [text-box:trim-both_cap_alphabetic]")} style={{ fontSize: `${size * 0.68}cqw` }}>
        <span className="font-extrabold">ESN</span> <span className="font-normal text-white/90">MESA</span>
      </span>
      {product && (
        <span className="self-center whitespace-nowrap border-l border-white/30 font-medium leading-none text-white/80" style={{ fontSize: `${size * 0.42}cqw`, paddingLeft: `${size * 0.3}cqw`, marginLeft: `${size * 0.05}cqw` }}>
          {product}
        </span>
      )}
    </span>
  );
}

/** One slide, sized in container units: the same slide full screen and as the presenter's preview. */
export function Slide({ show, links }: { show: Show; links: SlideLinks }) {
  const stage = stageAt(show.stage);
  const n = missionNumber(stage.mission);
  const host = links.joinUrl.replace(/^https?:\/\//, "");
  return (
    <div className="@container relative h-full w-full overflow-hidden bg-gradient-to-br from-esn via-esn to-esn-secondary text-white" data-testid="slide" data-stage={stage.key}>
      <div className="relative flex h-full flex-col p-[3cqw]">
        <header className="flex items-center justify-between text-[1.3cqw] font-semibold">
          {/* The welcome and the end carry the big mark; the other slides a small one. */}
          {stage.key === "welcome" || stage.key === "end" ? <span /> : <SlideBrand size={2.6} product="Operation MESA" />}
          {stage.minutes > 0 && <StageClock show={show} />}
        </header>

        {stage.key === "welcome" && (
          <div className="grid flex-1 grid-cols-[1.4fr_1fr] items-center gap-[4cqw]">
            <div>
              <SlideBrand size={6} />
              <p className="mt-[3cqw] text-[1.6cqw] font-semibold uppercase tracking-wider text-[#F7B567]">MESA Academy</p>
              <h1 className="mt-[0.5cqw] text-[6cqw] font-extrabold leading-none">Operation MESA</h1>
              <p className="mt-[1cqw] text-[2.2cqw] opacity-90">Your mission. Your team. Your MESA.</p>
              <ol className="mt-[3cqw] space-y-[1cqw] text-[1.9cqw]">
                <li>
                  1. Open <span className="font-bold">{host}</span> – or scan the code
                </li>
                <li>2. Type the access code, then “Get my practice account”</li>
                <li>3. Keep MESA open – the tasks come on the big screen</li>
              </ol>
            </div>
            <div className="justify-self-center">
              <Qr svg={links.joinQr} url={links.joinUrl} size="22cqw" />
            </div>
          </div>
        )}

        {stage.key === "brief" && (
          <div className="flex flex-1 flex-col justify-center">
            <h1 className="text-[5cqw] font-extrabold leading-tight">{stage.screen.headline}</h1>
            <ul className="mt-[2.5cqw] space-y-[1.2cqw] text-[2.3cqw]">
              {stage.screen.lines.map((l) => (
                <li key={l} className="flex gap-[1cqw]">
                  <Check className="mt-[0.5cqw] h-[2.2cqw] w-[2.2cqw] shrink-0 text-[#F7B567]" aria-hidden="true" />
                  {l}
                </li>
              ))}
            </ul>
            <p className="mt-[2.5cqw] text-[1.8cqw] text-[#F7B567]">Today&apos;s MESA is the practice site: real app, made-up people and events. Press every button.</p>
          </div>
        )}

        {stage.key === "flow" && (
          <div className="mt-[1.5cqw] flex min-h-0 flex-1 flex-col">
            <h1 className="text-[3.2cqw] font-extrabold">{stage.screen.headline}</h1>
            <div className="mt-[1.5cqw] min-h-0 flex-1 overflow-hidden rounded-[1cqw] bg-white p-[1.5cqw] text-gray-900">
              <Fit>
                <BigPicture variant="screen" reveal={show.step} />
              </Fit>
            </div>
          </div>
        )}

        {stage.mission && (
          <div className="mt-[2cqw] flex flex-1 flex-col">
            <p className="text-[1.8cqw] font-semibold uppercase tracking-wider text-[#F7B567]">
              Mission {n}
              {stage.part && <span className="normal-case tracking-normal"> · {stage.part.replace(/^part 2 · /, "part 2: ")}</span>}
            </p>
            <h1 className="text-[4.6cqw] font-extrabold leading-tight">{stage.screen.headline}</h1>
            <p className="mt-[0.6cqw] text-[2.2cqw] opacity-90">{stage.screen.lines[0]}</p>
            <ol className="mt-[2.5cqw] grid gap-[1.2cqw]">
              {stage.tasks.map((t, i) => (
                <li key={t} className="flex items-start gap-[1.2cqw] rounded-[0.8cqw] bg-white/10 p-[1.2cqw] text-[2cqw] leading-snug">
                  <span className="flex h-[2.8cqw] w-[2.8cqw] shrink-0 items-center justify-center rounded-full bg-[#F39A3C] text-[1.5cqw] font-bold text-esn">{i + 1}</span>
                  {t}
                </li>
              ))}
            </ol>
            <p className="mt-auto pt-[1.5cqw] text-[1.5cqw] opacity-85">
              Stuck? MESA Academy → Mission {n} has every step, with screenshots.
            </p>
          </div>
        )}

        {stage.key === "debrief" && (
          <div className="flex flex-1 flex-col justify-center">
            <h1 className="text-[5cqw] font-extrabold">{stage.screen.headline}</h1>
            <ol className="mt-[2.5cqw] space-y-[1.8cqw] text-[2.8cqw]">
              {stage.screen.lines.map((q, i) => (
                <li key={q}>
                  <span className="font-bold text-[#F7B567]">{i + 1}.</span> {q}
                </li>
              ))}
            </ol>
          </div>
        )}

        {stage.key === "end" && (
          <div className="grid flex-1 grid-cols-[1.4fr_1fr] items-center gap-[4cqw]">
            <div>
              <SlideBrand size={4.5} product="MESA Academy" />
              <h1 className="mt-[3cqw] text-[5.5cqw] font-extrabold leading-tight">{stage.screen.headline}</h1>
              <p className="mt-[1.5cqw] text-[2.2cqw] opacity-90">{stage.screen.lines[0]}</p>
              <p className="mt-[1.5cqw] text-[2cqw] font-semibold">{links.academyUrl.replace(/^https?:\/\//, "")}</p>
            </div>
            <div className="justify-self-center">
              <Qr svg={links.academyQr} url={links.academyUrl} size="20cqw" />
            </div>
          </div>
        )}

        <footer className="mt-[1.5cqw] flex items-center justify-between text-[1.1cqw] text-white/60">
          <span>ESN MESA · MESA Academy</span>
          <span className="tabular-nums">
            {show.stage + 1} / {STAGES.length}
          </span>
        </footer>

        {show.challenge && SURPRISE_CHALLENGES[show.challenge.index] && (
          <div className="absolute inset-[3cqw] flex flex-col justify-center rounded-[2cqw] bg-white p-[4cqw] text-gray-900 shadow-2xl" data-testid="challenge" role="dialog" aria-label="Surprise challenge">
            <p className="inline-flex items-center gap-[0.8cqw] text-[1.6cqw] font-bold uppercase tracking-wider text-[#B4610E]">
              <Gift className="h-[2cqw] w-[2cqw]" aria-hidden="true" /> Surprise challenge
            </p>
            <h2 className="mt-[1cqw] text-[3.6cqw] font-extrabold text-esn">{SURPRISE_CHALLENGES[show.challenge.index].title}</h2>
            <p className="mt-[1.5cqw] text-[2.4cqw] leading-snug">{SURPRISE_CHALLENGES[show.challenge.index].scenario}</p>
            {show.challenge.answer && <p className="mt-[2cqw] rounded-[1cqw] bg-emerald-50 p-[1.5cqw] text-[2cqw] leading-snug text-emerald-900">{SURPRISE_CHALLENGES[show.challenge.index].answer}</p>}
          </div>
        )}
      </div>
      {/* The pretzel's four colours along the bottom edge. */}
      <div className="absolute inset-x-0 bottom-0 flex h-[0.55cqw]" aria-hidden="true">
        {ESN_COLOURS.map((c) => (
          <span key={c} className="flex-1" style={{ background: c }} />
        ))}
      </div>
    </div>
  );
}

// ── The projector window ────────────────────────────────────────────────

/** Full-screen slides: ← → or a clicker, F for full screen. Follows the presenter view on the same laptop. */
export function SlidesWindow({ links }: { links: SlideLinks }) {
  const { show, go } = useShow();
  useKeys(go, true);
  const control = "rounded-full bg-white/20 p-2 text-white hover:bg-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";
  return (
    <div className="group fixed inset-0 z-[60] bg-esn">
      <Slide show={show} links={links} />
      <div className="absolute bottom-3 right-3 flex gap-2 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
        <button type="button" onClick={() => go(-1)} className={control} aria-label="Back">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <button type="button" onClick={() => go(1)} className={control} aria-label="Next" data-testid="slides-next">
          <ArrowRight className="h-5 w-5" />
        </button>
        <button type="button" onClick={toggleFullscreen} className={control} aria-label="Full screen">
          <Expand className="h-5 w-5" />
        </button>
        <Link href="/academy/present" className={control} aria-label="Presenter view">
          <UserCog className="h-5 w-5" />
        </Link>
      </div>
    </div>
  );
}

// ── The presenter view ──────────────────────────────────────────────────

function Card({ title, icon: Icon, children, className }: { title: string; icon: typeof Timer; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border border-gray-200 bg-white p-4 shadow-sm", className)} aria-label={title}>
      <h2 className="flex items-center gap-2 font-bold text-gray-900">
        <Icon className="h-4 w-4 text-esn" aria-hidden="true" />
        {title}
      </h2>
      <div className="mt-2">{children}</div>
    </section>
  );
}

/** The facilitator's laptop: preview, next/back, the clock, notes, what to play, challenges. */
export function PresenterView({ links }: { links: SlideLinks }) {
  const { show, go, jump, setChallenge, restart } = useShow();
  useKeys(go, false);
  const stage = stageAt(show.stage);
  const next = move(show, 1);
  const back = move(show, -1);
  const nextLabel = !next ? "" : next.stage !== show.stage ? `: ${STAGES[next.stage].title}` : `: ${PHASES[next.step]?.name ?? "next phase"}`;

  return (
    <div className="space-y-4" data-testid="presenter">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-esn">Presenter view · about {TOTAL_MINUTES} minutes</p>
          <h1 className="text-xl font-bold text-gray-900">Operation MESA</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/academy/present/screen" target="mesa-slides" className={buttonVariants()} data-testid="open-slides">
            <MonitorPlay className="h-4 w-4" aria-hidden="true" /> Open the slides
          </Link>
          <Button variant="outline" onClick={restart}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Start over
          </Button>
        </div>
      </div>
      <p className="text-sm text-gray-600">
        Move the slides window to the projector and press <kbd className="rounded border px-1">F</kbd> for full screen. Here: <kbd className="rounded border px-1">→</kbd> next, <kbd className="rounded border px-1">←</kbd> back – the slides follow. A clicker works in either window.
      </p>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-3">
          <div className="aspect-video overflow-hidden rounded-xl shadow-card ring-1 ring-gray-200" aria-label="Preview of the slide">
            <Slide show={show} links={links} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => go(-1)} disabled={!back} data-testid="present-back">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
            </Button>
            <Button size="lg" onClick={() => go(1)} disabled={!next} data-testid="present-next" className="min-w-0 whitespace-normal text-left">
              Next{nextLabel} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            <span className="ml-auto text-sm text-gray-700">
              {show.stage + 1} of {STAGES.length} · <StageClock show={show} className={cn(stage.minutes > 0 && "text-gray-700")} />
            </span>
          </div>

          <Card title={`Your notes – ${stage.title}`} icon={Sparkles}>
            <ul className="space-y-1.5 text-[15px] leading-relaxed text-gray-800" data-testid="notes">
              {stage.say.map((s) => (
                <li key={s} className="flex gap-2">
                  <span aria-hidden="true" className="text-[#D97A16]">
                    ›
                  </span>
                  {s}
                </li>
              ))}
            </ul>
            {stage.hints && (
              <div className="mt-3 rounded-lg bg-[#FEF3E6] p-3 text-sm text-gray-800">
                <p className="font-semibold text-[#7A3E05]">If someone is stuck</p>
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  {stage.hints.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          {stage.play && (
            <Card title={`You play the ${stage.play.as}`} icon={UserCog} className="border-esn/30">
              <p className="text-sm text-gray-600">
                Bring the private window to the front on the projector (Alt+Tab, on a Mac Cmd+Tab) – demo sign-in → <span className="font-semibold">{stage.play.as}</span>. Afterwards switch the projector back to the slides.
              </p>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-[15px] text-gray-900" data-testid="play">
                {stage.play.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </Card>
          )}
        </div>

        <div className="min-w-0 space-y-3">
          <Card title="The plan" icon={Timer}>
            <ol className="space-y-1">
              {STAGES.map((s, i) => (
                <li key={s.key}>
                  <button
                    type="button"
                    onClick={() => jump(i)}
                    aria-current={i === show.stage ? "step" : undefined}
                    className={cn("flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm", i === show.stage ? "bg-esn text-white" : i < show.stage ? "text-gray-500 hover:bg-gray-50" : "text-gray-900 hover:bg-gray-50")}
                  >
                    <span className="min-w-0 truncate">{s.title}</span>
                    {s.minutes > 0 && <span className="shrink-0 tabular-nums opacity-80">{s.minutes} min</span>}
                  </button>
                </li>
              ))}
            </ol>
          </Card>

          <Card title="Surprise challenge" icon={Gift}>
            <ul className="space-y-1.5">
              {SURPRISE_CHALLENGES.map((c, i) => (
                <li key={c.title} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-medium text-gray-900">{c.title}</span>
                  <span className="flex gap-1">
                    <Button size="sm" variant={show.challenge?.index === i ? "default" : "outline"} onClick={() => setChallenge({ index: i, answer: false })}>
                      Show
                    </Button>
                    {show.challenge?.index === i && (
                      <Button size="sm" variant="outline" onClick={() => setChallenge({ index: i, answer: !show.challenge!.answer })}>
                        {show.challenge.answer ? "Hide answer" : "Answer"}
                      </Button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            {show.challenge && (
              <Button className="mt-2" size="sm" variant="ghost" onClick={() => setChallenge(null)}>
                <X className="h-4 w-4" aria-hidden="true" /> Close the challenge
              </Button>
            )}
          </Card>

          <p className="text-sm text-gray-600">
            Before the workshop: equipment, the setup checklist and the script on paper are in the{" "}
            <Link href="/academy/workshop" className="font-semibold text-esn hover:underline">
              Workshop kit
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
