"use client";

// Show mode setup (/show/setup, spec "Setup screen"): audience (Members only
// / Public, default Public), the slides – on or off, dragged into order
// (dnd-kit; or with the move buttons from the keyboard) – time per slide
// 0.5×–2×, time window, then Start (the player in fullscreen) or Copy link.
// Public links are signed by the server and expire after 24 hours.
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DndContext, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { ArrowDown, ArrowUp, Copy, GripVertical, Play } from "lucide-react";
import { createShowLink } from "@/app/actions/show";
import { describeError } from "@/components/ActionButton";
import { useFeedback } from "@/components/Feedback";
import { FAMILIES, FAMILY_STYLES } from "@/lib/appreciation/colors";
import { AUDIENCES, DEFAULT_SHOW, SLIDE_INFO, SLIDE_KINDS, SPEEDS, WINDOWS, loopLabel, loopSeconds, showQuery, type ShowSettings, type SlideKind } from "@/lib/together/show";
import css from "@/components/together/together.module.css";
import { cn } from "@/lib/utils";

function Segmented<T extends string>({ label, value, options, onChange, name }: { label: string; name: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-[13px] font-semibold uppercase tracking-wider text-[#5E5A72]">{label}</legend>
      <div role="radiogroup" aria-label={label} className="grid gap-1 rounded-xl bg-[#E8E4EE] p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "flex min-h-11 cursor-pointer items-center justify-center rounded-[9px] px-2 text-center text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#00AEEF]",
              value === o.value ? "bg-white font-semibold text-[#1D1B3A] shadow-sm" : "text-[#5E5A72] hover:text-[#1D1B3A]"
            )}
          >
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function SlideRow({
  kind,
  index,
  count,
  on,
  toggle,
  move,
}: {
  kind: SlideKind;
  index: number;
  count: number;
  on: boolean;
  toggle: () => void;
  move: (to: number) => void;
}) {
  const { attributes, listeners, setNodeRef: dragRef, transform, isDragging } = useDraggable({ id: kind });
  const { setNodeRef: dropRef, isOver } = useDroppable({ id: kind });
  const info = SLIDE_INFO[kind];
  return (
    <li
      ref={dropRef}
      className={cn("flex items-center gap-3 border-b border-[#EEEAF2] bg-white px-3 py-2 text-sm last:border-b-0", isOver && "bg-[#FBE3F1]", isDragging && "relative z-10 shadow-lg")}
      style={transform ? { transform: `translate3d(0, ${transform.y}px, 0)` } : undefined}
      data-testid="show-slide-row"
      data-kind={kind}
    >
      <button type="button" ref={dragRef} {...listeners} {...attributes} aria-label={`Drag ${info.setupLabel}`} className="flex size-8 cursor-grab touch-none items-center justify-center rounded text-[#A39FB5] active:cursor-grabbing">
        <GripVertical className="size-4" aria-hidden />
      </button>
      <label className="flex min-h-10 flex-1 cursor-pointer items-center gap-3">
        <input type="checkbox" checked={on} onChange={toggle} className="size-[18px] accent-[#EC008C]" />
        <span className="flex-1">{info.setupLabel}</span>
        <span className="text-[#5E5A72]">{info.per ?? `${info.seconds} s`}</span>
      </label>
      <span className="flex gap-0.5">
        <button type="button" onClick={() => move(index - 1)} disabled={index === 0} aria-label={`Move ${info.setupLabel} up`} className="flex size-8 items-center justify-center rounded text-[#5E5A72] hover:bg-[#F1EEF6] disabled:opacity-30">
          <ArrowUp className="size-4" aria-hidden />
        </button>
        <button type="button" onClick={() => move(index + 1)} disabled={index === count - 1} aria-label={`Move ${info.setupLabel} down`} className="flex size-8 items-center justify-center rounded text-[#5E5A72] hover:bg-[#F1EEF6] disabled:opacity-30">
          <ArrowDown className="size-4" aria-hidden />
        </button>
      </span>
    </li>
  );
}

export function ShowSetup({ semesterLabel }: { semesterLabel: string }) {
  const router = useRouter();
  const { toast } = useFeedback();
  const [audience, setAudience] = useState<ShowSettings["audience"]>(DEFAULT_SHOW.audience);
  const [order, setOrder] = useState<SlideKind[]>([...SLIDE_KINDS]);
  const [on, setOn] = useState<Set<SlideKind>>(new Set(SLIDE_KINDS));
  const [speed, setSpeed] = useState(DEFAULT_SHOW.speed);
  const [span, setSpan] = useState(DEFAULT_SHOW.window);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor));

  const slides = order.filter((k) => on.has(k));
  const settings: ShowSettings = useMemo(() => ({ audience, slides, speed, window: span }), [audience, slides, speed, span]);

  function move(from: number, to: number) {
    if (to < 0 || to >= order.length) return;
    const next = [...order];
    const [k] = next.splice(from, 1);
    next.splice(to, 0, k!);
    setOrder(next);
  }
  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    move(order.indexOf(e.active.id as SlideKind), order.indexOf(e.over.id as SlideKind));
  }

  async function link(): Promise<string | null> {
    setError(null);
    if (!slides.length) {
      setError("Pick at least one slide.");
      return null;
    }
    if (audience === "members") return `/show?${showQuery(settings)}`;
    setBusy(true);
    const r = await createShowLink({ slides, speed, window: span });
    setBusy(false);
    if (!r.ok) {
      setError(describeError(r) ?? "Could not make the link.");
      return null;
    }
    return r.data.url;
  }

  async function start() {
    // Fullscreen needs the click itself: ask first, then make the link.
    document.documentElement.requestFullscreen?.().catch(() => {});
    const url = await link();
    if (url) router.push(url);
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }

  async function copy() {
    const url = await link();
    if (!url) return;
    try {
      await navigator.clipboard.writeText(`${location.origin}${url}`);
      toast(audience === "public" ? "Link copied. It works without login for 24 hours." : "Link copied. Members sign in to watch.");
    } catch {
      setError("Could not copy. Start the show and copy the address instead.");
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-10">
      <div className="flex flex-col gap-6">
        <div>
          <Segmented label="Audience" name="audience" value={audience} options={AUDIENCES} onChange={setAudience} />
          <p className="mt-2 text-[13px] leading-relaxed text-[#5E5A72]" aria-live="polite">
            {audience === "public"
              ? "Everyone's visibility settings apply. People set to \"Members only\" appear without names, and notes are shown only if the recipient allows screens."
              : "Only \"Not at all\" applies: members see each other's names. Anyone watching needs to sign in."}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[#5E5A72]">Slides · drag to reorder</h2>
          <DndContext id="show-slides" sensors={sensors} onDragEnd={onDragEnd}>
            <ol className="overflow-hidden rounded-2xl border border-[#E2DDE8] bg-white">
              {order.map((k, i) => (
                <SlideRow
                  key={k}
                  kind={k}
                  index={i}
                  count={order.length}
                  on={on.has(k)}
                  toggle={() => setOn((current) => {
                    const picked = new Set(current);
                    if (picked.has(k)) picked.delete(k);
                    else picked.add(k);
                    return picked;
                  })}
                  move={(to) => move(i, to)}
                />
              ))}
            </ol>
          </DndContext>
        </div>
      </div>

      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[#5E5A72]">Preview</h2>
          <div className="relative flex aspect-video flex-col justify-center gap-2 overflow-hidden rounded-2xl bg-[#16143A] p-7 text-white" aria-hidden>
            <div className="flex gap-1.5">
              {FAMILIES.map((f, i) => (
                <span key={f} className={cn("size-4 rounded", css.pop)} style={{ background: FAMILY_STYLES[f].color, animationDelay: `${i * 90}ms` }} />
              ))}
            </div>
            <p className="text-[10px] font-semibold tracking-[.12em] text-[#9FE3FB]">ESN MESA · {semesterLabel.toUpperCase()}</p>
            <p className="text-4xl font-bold leading-none">Made together.</p>
            <p className="absolute bottom-3 left-7 right-7 truncate text-[11px] text-[#B9B5CC]">{slides.map((k) => SLIDE_INFO[k].setupLabel).join(" → ") || "No slides"}</p>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="show-speed" className="flex justify-between text-[13px] font-semibold uppercase tracking-wider text-[#5E5A72]">
            <span>Time per slide</span>
            <span className="normal-case tracking-normal text-[#1D1B3A]" data-testid="show-loop">
              {speed}× · {loopLabel(loopSeconds(settings))} per loop
            </span>
          </label>
          <input
            id="show-speed"
            type="range"
            min={0}
            max={SPEEDS.length - 1}
            step={1}
            value={SPEEDS.indexOf(speed as (typeof SPEEDS)[number])}
            aria-valuetext={`${speed} times the default`}
            onChange={(e) => setSpeed(SPEEDS[Number(e.target.value)]!)}
            className="accent-[#EC008C]"
          />
        </div>

        <Segmented label="Time window" name="window" value={span} options={WINDOWS} onChange={setSpan} />

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-auto flex gap-3">
          <button type="button" onClick={start} disabled={busy} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#EC008C] px-4 text-base font-semibold text-white hover:bg-[#d1007c] disabled:opacity-60" data-testid="show-start">
            <Play className="size-[18px]" aria-hidden fill="currentColor" />
            Start fullscreen
          </button>
          <button type="button" onClick={copy} disabled={busy} className="flex min-h-12 items-center gap-2 rounded-2xl border border-[#DDD8E5] bg-white px-5 text-base font-semibold text-[#1D1B3A] hover:border-[#1D1B3A] disabled:opacity-60" data-testid="show-copy">
            <Copy className="size-4" aria-hidden />
            Copy link
          </button>
        </div>
        <p className="text-xs text-[#5E5A72]">Public links work without login and expire after 24 hours.</p>
      </div>
    </div>
  );
}
