"use client";

// The show mode player (spec "Playback"): a fixed 1920 × 1080 stage scaled
// to the screen with letterboxing, on navy; the loop's slides
// (lib/together/show.ts) with a 600 ms crossfade (instant with reduced
// motion); Screen Wake Lock while playing; the cursor hides after 2 s
// without movement; Space pauses, ← / → go back and forth, F toggles
// fullscreen, Esc leaves for the setup; the control bar shows on mouse move.
// Data refreshes in the background every 5 minutes and is kept in memory –
// a dropped connection keeps the loop going with the last good data; new
// data starts with the next loop. No service worker: the app's CSP
// ('strict-dynamic' scripts) does not allow registering one, and a reload
// needs the network anyway. A public link stops at its expiry.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Pause, Play } from "lucide-react";
import type { ShowData } from "@/lib/together/load";
import { buildPlaylist, type ShowSettings, type Slide } from "@/lib/together/show";
import { ClosingSlide, ConstellationSlide, CountriesSlide, NoteSlide, NumbersSlide, QuiltSlide, SpotlightSlide, TitleSlide } from "@/components/together/show/slides";
import { useReducedMotion } from "@/components/together/useReducedMotion";
import css from "@/components/together/together.module.css";
import { cn } from "@/lib/utils";

const W = 1920;
const H = 1080;
const REFRESH_MS = 5 * 60_000;
const IDLE_MS = 2000;

type Qr = { feedback: string; events: string; feedbackUrl: string; eventsUrl: string };

function SlideView({ slide, data, names, qr, noteIndex }: { slide: Slide; data: ShowData; names: Record<string, string>; qr: Qr; noteIndex: number }) {
  switch (slide.kind) {
    case "title":
      return <TitleSlide data={data} />;
    case "numbers":
      return <NumbersSlide data={data} />;
    case "countries":
      return <CountriesSlide data={data} names={names} />;
    case "quilt":
      return <QuiltSlide data={data} seconds={slide.seconds} />;
    case "note":
      return <NoteSlide note={slide.note} index={noteIndex} />;
    case "spotlight":
      return <SpotlightSlide event={slide.event} />;
    case "constellation":
      return <ConstellationSlide data={data} seconds={slide.seconds} />;
    case "closing":
      return <ClosingSlide data={data} qr={qr} />;
  }
}

export function ShowPlayer({
  settings,
  initial,
  dataQuery,
  expiresAt,
  countryNames,
  qr,
}: {
  settings: ShowSettings;
  initial: ShowData;
  /** The page's own query, for /show/data. */
  dataQuery: string;
  /** A public link's expiry (ms), else null. */
  expiresAt: number | null;
  countryNames: Record<string, string>;
  qr: Qr;
}) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const [data, setData] = useState(initial);
  const [names, setNames] = useState(countryNames);
  const pending = useRef<{ data: ShowData; names: Record<string, string> } | null>(null);
  const [loop, setLoop] = useState(0);
  const [previousNotes, setPreviousNotes] = useState<string[]>([]);
  const playlist = useMemo(() => buildPlaylist(settings, data, loop, previousNotes), [settings, data, loop, previousNotes]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [outgoing, setOutgoing] = useState<{ key: string; slide: Slide; data: ShowData; noteIndex: number } | null>(null);
  const [scale, setScale] = useState(0.5);
  const [idle, setIdle] = useState(false);
  const [expired, setExpired] = useState(false);
  const [offline, setOffline] = useState(false);

  const slide = playlist[Math.min(index, playlist.length - 1)]!;
  const key = `${loop}-${index}`;
  const noteIndex = playlist.slice(0, index + 1).filter((s) => s.kind === "note").length - 1;

  // ── Moving on ─────────────────────────────────────────────────────────────
  const shown = useRef({ key, slide, data, noteIndex });
  const go = useCallback(
    (delta: 1 | -1) => {
      const prev = shown.current;
      if (!reduced) setOutgoing(prev);
      if (delta === 1 && index + 1 >= playlist.length) {
        setPreviousNotes(playlist.flatMap((s) => (s.kind === "note" ? [s.note.id] : [])));
        if (pending.current) {
          setData(pending.current.data);
          setNames(pending.current.names);
          pending.current = null;
        }
        setLoop((l) => l + 1);
        setIndex(0);
      } else {
        setIndex((i) => Math.max(0, Math.min(playlist.length - 1, i + delta)));
      }
    },
    [index, playlist, reduced]
  );
  useEffect(() => {
    shown.current = { key, slide, data, noteIndex };
  }, [key, slide, data, noteIndex]);
  useEffect(() => {
    if (!outgoing) return;
    const t = setTimeout(() => setOutgoing(null), 650);
    return () => clearTimeout(t);
  }, [outgoing]);

  // The current slide's timer, kept across pause / resume.
  const remaining = useRef(slide.seconds * 1000);
  useEffect(() => {
    remaining.current = slide.seconds * 1000;
  }, [key, slide.seconds]);
  useEffect(() => {
    if (paused || expired) return;
    const started = performance.now();
    const t = setTimeout(() => go(1), remaining.current);
    return () => {
      clearTimeout(t);
      remaining.current = Math.max(0, remaining.current - (performance.now() - started));
    };
  }, [key, paused, expired, go]);

  // ── The stage fits the screen ─────────────────────────────────────────────
  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / W, window.innerHeight / H));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  // ── Wake lock ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!("wakeLock" in navigator) || paused || expired) return;
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const take = async () => {
      try {
        if (document.visibilityState === "visible" && !gone) lock = await navigator.wakeLock.request("screen");
      } catch {
        // Not allowed (battery saver, no user gesture yet): the projector may sleep.
      }
    };
    take();
    const onVisible = () => document.visibilityState === "visible" && take();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", onVisible);
      lock?.release().catch(() => {});
    };
  }, [paused, expired]);

  // ── Cursor and control bar ────────────────────────────────────────────────
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const wake = () => {
      setIdle(false);
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), IDLE_MS);
    };
    wake();
    window.addEventListener("mousemove", wake);
    window.addEventListener("pointerdown", wake);
    return () => {
      clearTimeout(t);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("pointerdown", wake);
    };
  }, []);

  // ── Keyboard ──────────────────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === " " || e.key === "Spacebar") {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "f" || e.key === "F") {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else document.documentElement.requestFullscreen?.().catch(() => {});
      } else if (e.key === "Escape" && !document.fullscreenElement) router.push("/show/setup");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, router]);

  // ── Background refresh, expiry ────────────────────────────────────────────
  useEffect(() => {
    const id = setInterval(async () => {
      try {
        const res = await fetch(`/show/data?${dataQuery}`, { cache: "no-store" });
        if (res.status === 410) return setExpired(true);
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { data: ShowData; countryNames: Record<string, string> };
        pending.current = { data: body.data, names: body.countryNames };
        setOffline(false);
      } catch {
        // Keep playing with the last good data.
        setOffline(true);
      }
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [dataQuery]);
  useEffect(() => {
    if (!expiresAt) return;
    const check = () => Date.now() >= expiresAt && setExpired(true);
    check();
    const id = setInterval(check, 30_000);
    return () => clearInterval(id);
  }, [expiresAt]);

  if (expired) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-[#16143A] p-8 text-center text-white" data-testid="show-expired">
        <h1 className="text-3xl font-bold">This show link has expired.</h1>
        <p className="max-w-md text-[#DCD9EA]">Public show links work for 24 hours. A member can start a new one from Show mode in the app.</p>
      </div>
    );
  }

  const controls = !idle || paused;
  return (
    <div className={cn("fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black", idle && !paused && "cursor-none")}>
      <div
        className={cn("relative shrink-0 overflow-hidden bg-[#16143A] font-sans text-white", paused && css.paused)}
        style={{ width: W, height: H, transform: `scale(${scale})` }}
        role="region"
        aria-roledescription="slideshow"
        aria-label={`Show mode: ${slide.label}, ${index + 1} of ${playlist.length}`}
        data-testid="show-stage"
        data-kind={slide.kind}
        data-index={index}
        data-slides={playlist.length}
        data-audience={data.audience}
      >
        {outgoing && outgoing.key !== key && (
          <div key={`out-${outgoing.key}`} className={cn("absolute inset-0", css.slideOut)} aria-hidden>
            <SlideView slide={outgoing.slide} data={outgoing.data} names={names} qr={qr} noteIndex={outgoing.noteIndex} />
          </div>
        )}
        <div key={key} className={cn("absolute inset-0", css.slideIn)}>
          <SlideView slide={slide} data={data} names={names} qr={qr} noteIndex={noteIndex} />
        </div>

        {/* Control bar: on mouse move or while paused. */}
        <div className={cn("absolute inset-x-40 bottom-14 flex items-center gap-7 transition-opacity duration-300", controls ? "opacity-100" : "pointer-events-none opacity-0")}>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Play" : "Pause"}
            className="flex size-16 shrink-0 items-center justify-center rounded-full bg-[#2B2860] text-white hover:bg-[#3A3780]"
            data-testid="show-toggle"
          >
            {paused ? <Play className="size-7" fill="currentColor" aria-hidden /> : <Pause className="size-7" fill="currentColor" aria-hidden />}
          </button>
          <div className="flex flex-1 gap-2.5">
            {playlist.map((s, i) => (
              <button key={i} type="button" onClick={() => { if (!reduced) setOutgoing(shown.current); setIndex(i); }} aria-label={`Go to slide ${i + 1}: ${s.label}`} className="h-7 flex-1 py-[11px]">
                <span className="block h-1.5 overflow-hidden rounded-full bg-[#3A3760]">
                  {i < index && <span className="block h-full bg-white" />}
                  {i === index && <span key={key} className={cn("block h-full bg-white", css.progress)} style={{ "--pd": `${slide.seconds}s` } as React.CSSProperties} />}
                </span>
              </button>
            ))}
          </div>
          <div className="whitespace-nowrap text-[26px] text-[#B9B5CC]">
            {slide.label} · {index + 1} / {playlist.length}
            {offline && <span className="ml-3 text-[#F8A86B]">offline – showing the last data</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
