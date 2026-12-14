"use client";

// The Constellation map (spec "Constellation map"): stars of equal size for
// everyone who may be drawn, each event's spanning tree in its category's
// colour, stardust for the people who came (brighter for returning ones),
// a week scrubber with Play (0.7 s per week, lines drawing in week by week;
// reduced motion jumps to the end), the newest week's lines brighter, and a
// card for a clicked star with an animated camera move to it.
//
// Interaction: drag to pan, wheel or pinch to zoom, keyboard + / − / arrows
// / 0 on the map; stars are focusable buttons (Enter selects) with a tooltip.
// Above 80 stars names show only when zoomed in, hovered or focused, and
// Play draws only the 10 most recent events' lines.
//
// Rendering: one SVG. The camera is a transform on one group, changed in
// requestAnimationFrame without re-rendering React; dust and lines are one
// path per event, so the DOM stays small (a few hundred nodes) and pans at
// 60 fps. Stars twinkle, dust drifts slightly – none of it with
// prefers-reduced-motion. The layout is precomputed and stable
// (lib/together/sky.ts). `stage`: show mode's projector version (plays once
// from week 1, no interaction, bigger names). `hero`: the website's Together page's
// full-width sky – no box, edges fading into the page, the controls as a
// glass bar; with `intro` it plays the semester once, quickly, when it
// comes into view.
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Maximize2, Pause, Play, ZoomIn, ZoomOut } from "lucide-react";
import type { Family } from "@/lib/appreciation/colors";
import { weekStart } from "@/lib/appreciation/semester";
import { NAMES_UP_TO, SKY_COLORS, countriesUpTo, eventDust, starConnections, type Sky, type SkyEvent } from "@/lib/together/sky";
import { hashString, seededRandom } from "@/lib/together/random";
import { useReducedMotion } from "@/components/together/useReducedMotion";
import css from "@/components/together/together.module.css";
import { cn } from "@/lib/utils";

const STEP_MS = 700;
/** The arrival play-through takes about this long, whatever the week. */
const INTRO_MS = 7000;
/** The hero's edges fade into the page (on the SVG only, not the controls). */
/** The light sky of the website: confetti instead of faint stars, white round buttons. */
const LIGHT_DOTS = ["#EC008C", "#00AEEF", "#7AC143", "#F47B20", "#2E3192"];
const LIGHT_BUTTON = "bg-white text-[#2E3192] shadow ring-1 ring-[#DCDCE8] hover:bg-[#2E3192] hover:text-white";
const DARK_BUTTON = "bg-white/10 text-white backdrop-blur hover:bg-white/20";

const HERO_MASK =
  "linear-gradient(to bottom, transparent 0, #000 14%, #000 84%, transparent 100%), linear-gradient(to right, transparent 0, #000 9%, #000 91%, transparent 100%)";
const MIN_K = 1;
const MAX_K = 4;
const NAME_ZOOM = 1.6;

interface DragState {
  pointers: Map<number, { x: number; y: number }>;
  moved: boolean;
  startDist?: number;
  startK?: number;
}

interface Camera {
  x: number;
  y: number;
  k: number;
}

const monthOf = (semester: string, week: number) => {
  const d = new Date(`${weekStart(semester, Math.max(1, week))}T12:00:00Z`);
  return d.toLocaleString("en-GB", { month: "short", timeZone: "UTC" });
};
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** One event's stardust: one path of round dots, drifting a little. */
const EventDust = memo(function EventDust({ event, cap, dim, width, height, color }: { event: SkyEvent; cap: number; dim: boolean; width: number; height: number; /** confetti on the light sky */ color?: string }) {
  const dots = useMemo(() => eventDust(event, cap, width, height), [event, cap, width, height]);
  const h = hashString(event.id);
  const d = (list: typeof dots) => list.map((p) => `M${p.x} ${p.y}h0.01`).join("");
  return (
    <g
      className={cn(css.drift, css.starFade)}
      style={{ "--dd": `${7 + (h % 7)}s`, "--dx": `${(h % 5) - 2}px`, "--dy": `${((h >> 3) % 5) - 2}px`, opacity: dim ? 0.15 : 1 } as React.CSSProperties}
    >
      <path d={d(dots.filter((p) => !p.bright))} stroke={color ?? "#CFE9FF"} strokeWidth={color ? 4 : 3.2} strokeLinecap="round" opacity={0.22} vectorEffect="non-scaling-stroke" />
      <path d={d(dots.filter((p) => p.bright))} stroke={color ?? "#CFE9FF"} strokeWidth={color ? 5 : 3.4} strokeLinecap="round" opacity={color ? 0.5 : 0.6} vectorEffect="non-scaling-stroke" />
    </g>
  );
});

export function SkyView({
  sky,
  semester,
  lastWeek,
  countryNames = {},
  stage = false,
  playFor,
  hero = false,
  intro = false,
  colors = SKY_COLORS,
}: {
  sky: Sky;
  /** "2026-2" (week labels). */
  semester: string;
  /** The scrubber's end: the current week, or the semester's last. */
  lastWeek: number;
  /** Code → name for the countries strip. */
  countryNames?: Record<string, string>;
  /** Show mode: plays once from week 1 within `playFor` ms. */
  stage?: boolean;
  playFor?: number;
  /** The page's full-width sky: no box, fading edges, glass controls. */
  hero?: boolean;
  /** Play the semester once when the sky comes into view (not with reduced motion). */
  intro?: boolean;
  /** The lines' colour per category (the website has its own palette). */
  colors?: Record<Family, string>;
}) {
  const reduced = useReducedMotion();
  const end = Math.max(1, lastWeek);
  const [week, setWeek] = useState(stage || intro ? 1 : end);
  const [playing, setPlaying] = useState(stage && !hero);
  const [fast, setFast] = useState(false);
  const glow = `glow${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [selected, setSelected] = useState<string | null>(null);
  const [tip, setTip] = useState<{ id: string; x: number; y: number } | null>(null);
  const [zoomedIn, setZoomedIn] = useState(false);
  const [k, setK] = useState(1);
  const step = stage && playFor ? Math.min(STEP_MS, (playFor * 0.7) / end) : fast ? Math.min(STEP_MS, INTRO_MS / end) : STEP_MS;

  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const world = useRef<SVGGElement>(null);
  const cam = useRef<Camera>({ x: sky.width / 2, y: sky.height / 2, k: 1 });
  const anim = useRef<number | null>(null);
  const drag = useRef<DragState | null>(null);

  // ── Camera ────────────────────────────────────────────────────────────────
  const apply = useCallback(() => {
    const c = cam.current;
    c.k = Math.min(MAX_K, Math.max(MIN_K, c.k));
    const halfW = sky.width / 2 / c.k;
    const halfH = sky.height / 2 / c.k;
    c.x = Math.min(sky.width - halfW, Math.max(halfW, c.x));
    c.y = Math.min(sky.height - halfH, Math.max(halfH, c.y));
    world.current?.setAttribute("transform", `translate(${sky.width / 2} ${sky.height / 2}) scale(${c.k}) translate(${-c.x} ${-c.y})`);
    svg.current?.style.setProperty("--k", String(c.k));
    const zin = c.k >= NAME_ZOOM;
    setZoomedIn((z) => (z === zin ? z : zin));
    setK((old) => (Math.abs(old - c.k) < 0.01 ? old : Math.round(c.k * 100) / 100));
  }, [sky.width, sky.height]);

  const animateTo = useCallback(
    (target: Camera, ms = 700) => {
      if (anim.current) cancelAnimationFrame(anim.current);
      if (reduced || ms <= 0) {
        cam.current = { ...target };
        apply();
        return;
      }
      const from = { ...cam.current };
      const t0 = performance.now();
      const frame = (t: number) => {
        const p = Math.min(1, (t - t0) / ms);
        const e = ease(p);
        cam.current = { x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e, k: from.k + (target.k - from.k) * e };
        apply();
        anim.current = p < 1 ? requestAnimationFrame(frame) : null;
      };
      anim.current = requestAnimationFrame(frame);
    },
    [apply, reduced]
  );

  useEffect(() => {
    apply();
    return () => {
      if (anim.current) cancelAnimationFrame(anim.current);
    };
  }, [apply]);

  /** Screen point → sky coordinates. */
  const toSky = useCallback(
    (clientX: number, clientY: number) => {
      const r = svg.current!.getBoundingClientRect();
      const s = r.width / sky.width;
      const c = cam.current;
      return { x: ((clientX - r.left) / s - sky.width / 2) / c.k + c.x, y: ((clientY - r.top) / s - sky.height / 2) / c.k + c.y };
    },
    [sky.width, sky.height]
  );

  /** Zoom by `factor` keeping the sky point under (clientX, clientY) in place. */
  const zoomAt = useCallback(
    (factor: number, clientX?: number, clientY?: number) => {
      const c = cam.current;
      const nk = Math.min(MAX_K, Math.max(MIN_K, c.k * factor));
      if (clientX === undefined || clientY === undefined) {
        cam.current = { ...c, k: nk };
      } else {
        const p = toSky(clientX, clientY);
        cam.current = { k: nk, x: p.x - (p.x - c.x) * (c.k / nk), y: p.y - (p.y - c.y) * (c.k / nk) };
      }
      apply();
    },
    [apply, toSky]
  );

  // Wheel zoom (a non-passive listener, so the page does not scroll). The
  // full-width hero lets the page scroll: it zooms with Ctrl / ⌘ (and a
  // trackpad pinch, which arrives as Ctrl + wheel) and says so once tried.
  const [wheelHint, setWheelHint] = useState(false);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || stage) return;
    const onWheel = (e: WheelEvent) => {
      if (hero && !e.ctrlKey && !e.metaKey) {
        setWheelHint(true);
        if (hintTimer.current) clearTimeout(hintTimer.current);
        hintTimer.current = setTimeout(() => setWheelHint(false), 1400);
        return;
      }
      e.preventDefault();
      if (anim.current) cancelAnimationFrame(anim.current);
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      if (hintTimer.current) clearTimeout(hintTimer.current);
    };
  }, [zoomAt, stage, hero]);

  function onPointerDown(e: React.PointerEvent) {
    if (stage) return;
    if (anim.current) cancelAnimationFrame(anim.current);
    const d: DragState = drag.current ?? { pointers: new Map(), moved: false };
    d.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (d.pointers.size === 1) d.moved = false;
    if (d.pointers.size === 2) {
      const [a, b] = [...d.pointers.values()];
      d.startDist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      d.startK = cam.current.k;
    }
    drag.current = d;
  }
  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d || !d.pointers.has(e.pointerId)) return;
    const prev = d.pointers.get(e.pointerId)!;
    d.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (d.pointers.size === 2 && d.startDist) {
      const [a, b] = [...d.pointers.values()];
      const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      const target = (d.startK ?? 1) * (dist / d.startDist);
      zoomAt(target / cam.current.k, (a!.x + b!.x) / 2, (a!.y + b!.y) / 2);
      d.moved = true;
      return;
    }
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    if (!d.moved && Math.hypot(dx, dy) < 3) return;
    if (!d.moved) (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    d.moved = true;
    const s = svg.current!.getBoundingClientRect().width / sky.width;
    cam.current.x -= dx / s / cam.current.k;
    cam.current.y -= dy / s / cam.current.k;
    apply();
    setTip(null);
  }
  function onPointerUp(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    d.pointers.delete(e.pointerId);
    if (d.pointers.size < 2) d.startDist = undefined;
    if (d.pointers.size === 0) setTimeout(() => (drag.current = null), 0);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (stage) return;
    const pan = 60 / cam.current.k;
    const c = cam.current;
    const keys: Record<string, () => void> = {
      "+": () => animateTo({ ...c, k: c.k * 1.4 }, 250),
      "=": () => animateTo({ ...c, k: c.k * 1.4 }, 250),
      "-": () => animateTo({ ...c, k: c.k / 1.4 }, 250),
      _: () => animateTo({ ...c, k: c.k / 1.4 }, 250),
      ArrowLeft: () => animateTo({ ...c, x: c.x - pan }, 180),
      ArrowRight: () => animateTo({ ...c, x: c.x + pan }, 180),
      ArrowUp: () => animateTo({ ...c, y: c.y - pan }, 180),
      ArrowDown: () => animateTo({ ...c, y: c.y + pan }, 180),
      "0": () => animateTo({ x: sky.width / 2, y: sky.height / 2, k: 1 }),
      Escape: () => reset(),
    };
    const fn = keys[e.key];
    if (fn) {
      e.preventDefault();
      fn();
    }
  }

  // ── Play ────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!playing) return;
    if (reduced) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reduced motion: Play shows the end at once.
      setWeek(end);
      setPlaying(false);
      return;
    }
    const id = setInterval(() => {
      setWeek((w) => {
        if (w >= end) {
          setPlaying(false);
          return end;
        }
        return w + 1;
      });
    }, step);
    return () => clearInterval(id);
  }, [playing, reduced, end, step]);

  // The play-through once the sky comes into view (reduced motion shows the end at once).
  const introDone = useRef(false);
  useEffect(() => {
    const el = box.current;
    if (!hero || !(intro || stage) || introDone.current || !el) return;
    const start = () => {
      introDone.current = true;
      if (reduced) return setWeek(end);
      setFast(!stage);
      setPlaying(true);
    };
    if (reduced || typeof IntersectionObserver === "undefined") return start();
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        start();
      },
      { threshold: 0.35 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hero, intro, stage, reduced, end]);

  function play() {
    setFast(false);
    if (playing) return setPlaying(false);
    reset();
    if (reduced) return setWeek(end);
    setWeek(week >= end ? 1 : week);
    setPlaying(true);
  }

  // ── Selection ───────────────────────────────────────────────────────────
  const starById = useMemo(() => new Map(sky.stars.map((s) => [s.id, s])), [sky]);
  function focusStar(id: string) {
    if (selected === id) return reset();
    setSelected(id);
    const s = starById.get(id);
    if (!s) return;
    const r = svg.current?.getBoundingClientRect();
    // On a narrow map leave room for the card on the right.
    const shift = r && r.width < 900 ? 0 : 150;
    const k = Math.max(cam.current.k, 1.8);
    animateTo({ x: s.x + shift / k, y: s.y, k });
  }
  function reset() {
    setSelected(null);
    animateTo({ x: sky.width / 2, y: sky.height / 2, k: 1 });
  }

  const live = useMemo(() => sky.events.filter((e) => e.week <= week), [sky, week]);
  const many = sky.stars.length > NAMES_UP_TO;
  const drawn = playing && many ? live.slice(-10) : live;
  const active = useMemo(() => new Set(live.flatMap((e) => e.stars)), [live]);
  const conn = useMemo(() => (selected ? starConnections(sky, selected, week) : null), [sky, selected, week]);
  const background = useMemo(() => {
    const r = seededRandom(`sky:${semester}`);
    return Array.from({ length: 160 }, () => ({ x: r() * sky.width, y: r() * sky.height, r: r() * 1.1 + 0.3, o: r() * 0.35 + 0.1, tw: 2 + r() * 4, d: r() * 4 }));
  }, [semester, sky.width, sky.height]);
  const countries = useMemo(() => countriesUpTo(sky, week), [sky, week]);
  const checkins = live.reduce((s, e) => s + e.checkins, 0);
  const selStar = selected ? starById.get(selected) : null;
  const showNames = !many || zoomedIn;
  const tipStar = tip ? starById.get(tip.id) : null;
  const tipEvents = tip ? live.filter((e) => e.stars.includes(tip.id)).length : 0;
  const progress = end > 1 ? ((week - 1) / (end - 1)) * 100 : 100;

  const showTip = (id: string, el: Element) => {
    const r = el.getBoundingClientRect();
    const b = box.current!.getBoundingClientRect();
    setTip({ id, x: r.left + r.width / 2 - b.left, y: r.top - b.top });
  };

  return (
    <div className={cn("flex flex-col gap-4", stage && "h-full")} data-testid="sky">
      <div
        ref={box}
        className={cn("relative select-none overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9FE3FB]", !hero && "rounded-2xl bg-[#0B0A24]", !stage && "cursor-grab active:cursor-grabbing", stage ? "flex-1" : hero ? "touch-pan-y" : "touch-none")}
        tabIndex={stage ? -1 : 0}
        role={stage ? undefined : "application"}
        aria-roledescription={stage ? undefined : "map"}
        aria-label={stage ? undefined : "Constellation map. Drag or use the arrow keys to move, + and − to zoom, 0 to reset. Tab to the stars."}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => setTip(null)}
      >
        <svg
          ref={svg}
          viewBox={`0 0 ${sky.width} ${sky.height}`}
          className="block h-auto w-full"
          style={{ "--k": 1, ...(hero ? { maskImage: HERO_MASK, WebkitMaskImage: HERO_MASK, maskComposite: "intersect", WebkitMaskComposite: "source-in" } : {}) } as React.CSSProperties}
          aria-hidden={stage || undefined}
        >
          <title>Constellation map of members connected by shared events</title>
          <defs>
            <radialGradient id={glow}>
              <stop offset="0" stopColor={hero ? "#2E3192" : "#FFFFFF"} stopOpacity={hero ? 0.3 : 0.5} />
              <stop offset="0.3" stopColor={hero ? "#2E3192" : "#CFE9FF"} stopOpacity={0.16} />
              <stop offset="1" stopColor={hero ? "#2E3192" : "#CFE9FF"} stopOpacity={0} />
            </radialGradient>
            <radialGradient id={`${glow}-sel`}>
              <stop offset="0" stopColor={hero ? "#EC008C" : "#FFE27A"} stopOpacity={0.7} />
              <stop offset="0.35" stopColor={hero ? "#EC008C" : "#FFE27A"} stopOpacity={0.22} />
              <stop offset="1" stopColor={hero ? "#EC008C" : "#FFE27A"} stopOpacity={0} />
            </radialGradient>
          </defs>
          {!hero && <rect width={sky.width} height={sky.height} fill="#0B0A24" />}
          {background.map((d, i) => (
            <circle key={`b${i}`} cx={d.x} cy={d.y} r={hero ? d.r * 2 : d.r} fill={hero ? LIGHT_DOTS[i % LIGHT_DOTS.length] : "#FFFFFF"} opacity={d.o} className={css.twinkle} style={{ "--tw": `${d.tw}s`, "--twd": `${d.d}s` } as React.CSSProperties} />
          ))}
          <g ref={world}>
            {live.map((e) => (
              <EventDust key={e.id} event={e} cap={stage ? 90 : 120} dim={!!conn && !e.stars.includes(selected!)} width={sky.width} height={sky.height} color={hero ? colors[e.family] : undefined} />
            ))}
            {drawn.map((e) => {
              if (!e.edges.length) return null;
              const d = e.edges
                .map(([a, b]) => {
                  const pa = starById.get(a);
                  const pb = starById.get(b);
                  return pa && pb ? `M${pa.x} ${pa.y}L${pb.x} ${pb.y}` : "";
                })
                .join("");
              const touches = conn ? e.stars.includes(selected!) : false;
              const opacity = conn ? (touches ? 0.95 : 0.06) : e.week === week ? 0.9 : hero ? 0.6 : 0.42;
              return [
                <path
                  key={`${e.id}-glow`}
                  d={d}
                  pathLength={1}
                  fill="none"
                  stroke={colors[e.family]}
                  strokeWidth={touches ? 10 : e.week === week ? 8 : 6}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  opacity={opacity * 0.16}
                  className={cn(css.lineFade, css.draw)}
                />,
                <path
                  key={`${e.id}-lines`}
                  d={d}
                  pathLength={1}
                  fill="none"
                  stroke={colors[e.family]}
                  strokeWidth={(touches ? 2.6 : e.week === week ? 1.9 : 1.4) + (hero ? 0.8 : 0)}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  opacity={opacity}
                  className={cn(css.lineFade, css.draw)}
                />,
              ];
            })}
            {sky.stars.map((s) => {
              const lit = active.has(s.id);
              const isSel = s.id === selected;
              const dim = conn ? !isSel && !conn.peers.has(s.id) : false;
              const nameVisible = !!s.name && (showNames || isSel || tip?.id === s.id || (conn?.peers.has(s.id) ?? false));
              const h = hashString(s.id);
              return (
                <g
                  key={s.id}
                  role={stage ? undefined : "button"}
                  tabIndex={stage ? undefined : 0}
                  aria-label={stage ? undefined : s.name ?? "A member"}
                  aria-pressed={stage ? undefined : isSel}
                  data-testid="sky-star"
                  className={cn(css.starFade, !stage && "cursor-pointer outline-none [&:focus-visible>circle:first-child]:stroke-[#9FE3FB]")}
                  style={{ opacity: !lit ? 0.22 : dim ? 0.28 : 1 }}
                  onClick={(e) => {
                    if (stage || drag.current?.moved) return;
                    e.stopPropagation();
                    focusStar(s.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      e.stopPropagation();
                      focusStar(s.id);
                    }
                  }}
                  onPointerEnter={(e) => !stage && !drag.current?.moved && showTip(s.id, e.currentTarget)}
                  onPointerLeave={() => setTip((t) => (t?.id === s.id ? null : t))}
                  onFocus={(e) => !stage && showTip(s.id, e.currentTarget)}
                  onBlur={() => setTip((t) => (t?.id === s.id ? null : t))}
                >
                  <circle cx={s.x} cy={s.y} r={14} fill={hero ? "#2E3192" : "#FFFFFF"} fillOpacity={0.05} stroke="transparent" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                  <circle cx={s.x} cy={s.y} r={isSel ? 30 : 20} fill={`url(#${isSel ? `${glow}-sel` : glow})`} />
                  <circle
                    cx={s.x}
                    cy={s.y}
                    r={hero ? (isSel ? 9 : 6.5) : isSel ? 5 : 3.4}
                    fill={hero ? (isSel ? "#EC008C" : "#2E3192") : isSel ? "#FFE27A" : "#FFFFFF"}
                    stroke={hero ? "#FFFFFF" : undefined}
                    strokeWidth={hero ? 2 : undefined}
                    className={isSel ? undefined : css.twinkle}
                    style={{ "--tw": `${2.6 + (h % 20) / 10}s`, "--twd": `${(h % 30) / 10}s` } as React.CSSProperties}
                  />
                  {nameVisible && !(stage && hero) && (
                    <text
                      x={s.x}
                      y={s.y + 22 / Math.max(1, k)}
                      textAnchor="middle"
                      fill={hero ? "#1D1B3A" : isSel ? "#FFFFFF" : "#DCD9EA"}
                      className="pointer-events-none"
                      style={{ fontSize: `calc(${stage ? 19 : 13}px / var(--k))`, fontWeight: isSel || hero ? 700 : 500 }}
                    >
                      {s.name}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {hero && !stage && (
          <p
            aria-hidden
            className={cn(
              "pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/60 px-4 py-2 text-sm font-semibold text-white backdrop-blur transition-opacity duration-300",
              wheelHint ? "opacity-100" : "opacity-0"
            )}
          >
            Hold Ctrl or ⌘ and scroll to zoom
          </p>
        )}

        {tip && tipStar && !stage && (
          <div className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1D1B3A] shadow-lg" style={{ left: tip.x, top: tip.y - 6 }} role="tooltip">
            {tipStar.name ?? "A member"}
            <span className="block font-normal text-[#5E5A72]">{tipEvents ? `${tipEvents === 1 ? "1 event" : `${tipEvents} events`} so far` : "Not yet this week"}</span>
          </div>
        )}

        {!stage && (
          <div className={cn("absolute flex gap-1.5", hero ? "bottom-24 left-[max(1rem,calc(50%-35rem))]" : "bottom-3 left-3")}>
            <button type="button" aria-label="Zoom in" disabled={k >= MAX_K} onClick={() => animateTo({ ...cam.current, k: cam.current.k * 1.4 }, 250)} className={cn("flex size-10 items-center justify-center rounded-full disabled:opacity-40", hero ? LIGHT_BUTTON : DARK_BUTTON)}>
              <ZoomIn className="size-4" aria-hidden />
            </button>
            <button type="button" aria-label="Zoom out" disabled={k <= MIN_K} onClick={() => animateTo({ ...cam.current, k: cam.current.k / 1.4 }, 250)} className={cn("flex size-10 items-center justify-center rounded-full disabled:opacity-40", hero ? LIGHT_BUTTON : DARK_BUTTON)}>
              <ZoomOut className="size-4" aria-hidden />
            </button>
            <button type="button" aria-label="Show whole sky" onClick={reset} className={cn("flex size-10 items-center justify-center rounded-full", hero ? LIGHT_BUTTON : DARK_BUTTON)}>
              <Maximize2 className="size-4" aria-hidden />
            </button>
          </div>
        )}

        {conn && selStar && !stage && (
          <div
            key={selStar.id}
            className={cn("absolute flex w-[300px]", hero ? "right-[max(1rem,calc(50%-35rem))] top-16" : "right-3 top-3", " max-w-[calc(100%-1.5rem)] flex-col gap-2.5 rounded-[20px] bg-white p-5 text-[#1D1B3A] shadow-xl", css.fadeUp)}
            data-testid="sky-card"
            role="status"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-[#5E5A72]">Constellation of</p>
            <h2 className="text-2xl font-bold">{selStar.name ?? "A member"}</h2>
            {conn.welcomed > 0 && <p className="text-sm font-semibold">Events they worked on welcomed {conn.welcomed} {conn.welcomed === 1 ? "person" : "people"}</p>}
            <p className="text-sm text-[#5E5A72]">Connected to {conn.peers.size} people through:</p>
            <ul className="flex flex-wrap gap-1.5">
              {conn.events.map((e, i) => (
                <li key={e.id} className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", css.pop)} style={{ background: colors[e.family], color: hero ? (e.family === "trip" ? "#FFFFFF" : "#000000") : "#1D1B3A", animationDelay: `${i * 60}ms` }}>
                  {e.title}
                </li>
              ))}
            </ul>
            <button type="button" onClick={reset} className="mt-1 min-h-10 self-start rounded-[10px] border border-[#DDD8E5] px-3.5 text-[13px] font-semibold hover:border-[#1D1B3A]">
              Show whole sky
            </button>
          </div>
        )}
      </div>

      {!(stage && hero) && (
      <div
        className={cn(
          "flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl px-4 py-3",
          hero ? "relative z-10 mx-4 -mt-16 bg-white/90 text-[#1D1B3A] shadow-[0_14px_40px_rgba(46,49,146,.16)] ring-1 ring-[#DCDCE8] backdrop-blur-md sm:mx-auto sm:w-[min(100%-2rem,72rem)]" : "bg-[#17153A] text-white",
          stage && "text-[26px]"
        )}
      >
        {!stage && (
          <button
            type="button"
            onClick={play}
            aria-label={playing ? "Pause" : "Play the semester"}
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#EC008C] text-white transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {playing ? <Pause className="size-5" aria-hidden fill="currentColor" /> : <Play className="size-5" aria-hidden fill="currentColor" />}
          </button>
        )}
        <label htmlFor={stage ? undefined : "sky-week"} className={cn("whitespace-nowrap font-semibold tabular-nums", stage ? "" : "w-32 text-sm")}>
          Week {week} · {monthOf(semester, week)}
        </label>
        {!stage ? (
          <div className="relative flex min-w-40 flex-1 items-center">
            <div aria-hidden className={cn("pointer-events-none absolute inset-x-0 h-1.5 rounded-full", hero ? "bg-[#DCDCE8]" : "bg-[#3A3760]")}>
              <div className="h-full rounded-full bg-[#00AEEF] transition-[width] duration-300" style={{ width: `${progress}%` }} />
            </div>
            <input
              id="sky-week"
              type="range"
              min={1}
              max={end}
              step={1}
              value={week}
              aria-valuetext={`Week ${week}, ${monthOf(semester, week)}`}
              onChange={(e) => {
                setPlaying(false);
                setWeek(Number(e.target.value));
              }}
              className="relative h-6 w-full cursor-pointer appearance-none bg-transparent [&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-[#EC008C] [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#EC008C] [&::-webkit-slider-thumb]:shadow"
            />
          </div>
        ) : (
          <div aria-hidden className="h-2 flex-1 rounded-full bg-[#3A3760]">
            <div className="h-full rounded-full bg-[#00AEEF] transition-[width] duration-500" style={{ width: `${progress}%` }} />
          </div>
        )}
        <p className={cn(hero ? "text-[#3A3A55]" : "text-[#B9B5CC]", "tabular-nums", stage ? "" : "text-[13px]")} data-testid="sky-summary">
          {live.length} events · {checkins} check-ins{countries.length > 0 && ` · people from ${countries.length} countries`}
        </p>
      </div>
      )}

      {!stage && countries.length > 0 && (
        <section aria-label="Countries" className={cn("flex flex-col gap-2", hero && "mx-4 sm:mx-auto sm:w-[min(100%-2rem,72rem)]")}>
          <h2 className="text-sm font-semibold text-white">People from {countries.length} countries</h2>
          <ul className="flex flex-wrap gap-1.5" data-testid="sky-countries">
            {countries.map((c) => (
              <li key={c} title={countryNames[c] ?? c} className={cn("rounded-md bg-[#211E4D] px-2 py-1 text-xs font-semibold tracking-wider text-[#DCD9EA]", css.pop)}>
                <span aria-hidden>{c}</span>
                <span className="sr-only">{countryNames[c] ?? c}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
