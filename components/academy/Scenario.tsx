"use client";

// A scenario (lib/academy/scenarios.ts): a real-life situation, a decision,
// and instant feedback – a wrong answer says why and links to the part that
// explains it; a right one says why it matters in real life. Four kinds:
// choose, put in order, match, tap the screenshot. All in the Academy: nothing
// here calls MESA. Solved once = done for good (progress in this browser).
import { useId, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Check, Lightbulb, RotateCcw, X } from "lucide-react";
import { XP } from "@/lib/academy/missions";
import { useAcademyProgress } from "@/lib/academy/progress";
import { scenarioKey } from "@/lib/academy/scenarios";
import type { Scenario } from "@/lib/academy/types";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";

export interface ShotData {
  src: string;
  srcSm: string;
  width: number;
  height: number;
  marks: Array<{ n: number; label: string; x: number; y: number; w: number; h: number }>;
}

const KIND_LABEL: Record<Scenario["kind"], string> = {
  choice: "What would you do?",
  order: "Put in order",
  match: "Match",
  hotspot: "Find it on the screen",
};

/** A fixed shuffle (so the page renders the same on the server and in the browser), never the right order itself. */
function shuffled<T>(xs: T[], seed: number): T[] {
  const out = [...xs];
  let s = seed || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  if (out.every((x, i) => x === xs[i])) out.push(out.shift()!);
  return out;
}
const seedOf = (id: string) => [...id].reduce((n, c) => n + c.charCodeAt(0), 0);

type Result = { ok: boolean; text: string } | null;

export function ScenarioCard({ scenario: sc, shot, learn }: { scenario: Scenario; shot?: ShotData; learn: { href: string; title: string } }) {
  const { has, set } = useAcademyProgress();
  const key = scenarioKey(sc);
  const solvedBefore = has(key);
  const [result, setResult] = useState<Result>(null);
  const [again, setAgain] = useState(0);
  const showSolved = solvedBefore && !result && again === 0;
  const answer = (r: { ok: boolean; text: string }) => {
    setResult(r);
    if (r.ok) set(key, true);
  };
  const titleId = useId();

  return (
    <article id={`scenario-${sc.id}`} aria-labelledby={titleId} className="scroll-mt-20 rounded-2xl border border-gray-200 bg-white p-4 shadow-card sm:p-5" data-testid={`scenario-${sc.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-xs font-bold uppercase tracking-[0.08em] text-esn-secondary">Scenario · {KIND_LABEL[sc.kind]}</p>
        {solvedBefore && (
          <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-1 text-xs font-semibold text-emerald-800">
            <Check className="h-3.5 w-3.5" aria-hidden="true" /> Solved
          </span>
        )}
      </div>
      <h3 id={titleId} className="mt-1 text-lg font-bold text-gray-900">
        {sc.title}
      </h3>
      <p className="mt-2 rounded-xl bg-esn/[0.04] px-3.5 py-2.5 text-[15px] text-gray-800">{sc.situation}</p>
      <p className="mt-3 font-semibold text-gray-900">{sc.question}</p>

      <div className="mt-3" key={again}>
        {sc.kind === "choice" && <ChoiceBody sc={sc} solved={showSolved} onAnswer={answer} />}
        {sc.kind === "order" && <OrderBody sc={sc} solved={showSolved} onAnswer={answer} />}
        {sc.kind === "match" && <MatchBody sc={sc} solved={showSolved} onAnswer={answer} />}
        {sc.kind === "hotspot" && shot && <HotspotBody sc={sc} shot={shot} solved={showSolved} onAnswer={answer} />}
      </div>

      <div aria-live="polite">
        {result && !result.ok && (
          <div className="mt-3 rounded-xl bg-warning-soft px-3.5 py-2.5 text-sm text-[#5C2E03]" data-testid="scenario-feedback">
            <p>
              <strong>Not quite. </strong>
              {result.text}
            </p>
            <p className="mt-1">
              <a href={learn.href} className="font-semibold text-esn underline-offset-2 hover:underline">
                Read it again: {learn.title} ↑
              </a>
            </p>
          </div>
        )}
        {(result?.ok || showSolved) && (
          <div className="academy-rise mt-3 rounded-xl bg-success-soft px-3.5 py-2.5 text-sm text-emerald-950" data-testid="scenario-feedback">
            <p>
              <strong>{result?.ok ? `Right! +${XP.scenario} XP. ` : "Solved. "}</strong>
              {result?.ok && result.text}
            </p>
            <p className="mt-1.5 flex gap-1.5">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#B4610E]" aria-hidden="true" />
              <span>
                <strong className="font-semibold">Why it matters: </strong>
                {sc.why}
              </span>
            </p>
          </div>
        )}
      </div>
      {(result?.ok || showSolved) && (
        <button
          type="button"
          onClick={() => (setResult(null), setAgain((n) => n + 1))}
          className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-gray-900 hover:underline"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" /> Try it again
        </button>
      )}
    </article>
  );
}

type Body<K extends Scenario["kind"]> = { sc: Extract<Scenario, { kind: K }>; solved: boolean; onAnswer: (r: { ok: boolean; text: string }) => void };

function ChoiceBody({ sc, solved, onAnswer }: Body<"choice">) {
  const [picked, setPicked] = useState<number | null>(solved ? sc.choices.findIndex((c) => c.correct) : null);
  const group = useId();
  return (
    <fieldset className="grid gap-2">
      <legend className="sr-only">{sc.question}</legend>
      {sc.choices.map((c, i) => {
        const isPicked = picked === i;
        return (
          <label
            key={c.text}
            className={cn(
              "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-[15px] transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
              isPicked && c.correct && "border-emerald-300 bg-success-soft text-emerald-950",
              isPicked && !c.correct && "border-red-200 bg-red-50 text-red-950",
              !isPicked && "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
            )}
            data-testid="scenario-choice"
          >
            <input
              type="radio"
              name={group}
              className="sr-only"
              checked={isPicked}
              onChange={() => {
                setPicked(i);
                onAnswer({ ok: !!c.correct, text: c.feedback });
              }}
            />
            <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full border", isPicked ? (c.correct ? "border-emerald-600 bg-emerald-600 text-white" : "border-red-500 bg-red-500 text-white") : "border-gray-300")} aria-hidden="true">
              {isPicked && (c.correct ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />)}
            </span>
            {c.text}
          </label>
        );
      })}
    </fieldset>
  );
}

function OrderBody({ sc, solved, onAnswer }: Body<"order">) {
  const start = useMemo(() => shuffled(sc.items, seedOf(sc.id)), [sc]);
  const [order, setOrder] = useState(solved ? sc.items : start);
  const [checked, setChecked] = useState(solved);
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
    setChecked(false);
  };
  return (
    <div>
      <ol className="space-y-2" aria-label="Your order">
        {order.map((item, i) => {
          const right = checked && item === sc.items[i];
          const wrong = checked && !right;
          return (
            <li key={item} className={cn("flex items-center gap-2 rounded-xl border px-3 py-2", right ? "border-emerald-300 bg-success-soft" : wrong ? "border-[#F39A3C]/60 bg-warning-soft" : "border-gray-200 bg-white")} data-testid="scenario-order-item">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-esn/[0.08] text-xs font-bold text-esn" aria-hidden="true">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 text-[15px] text-gray-900">{item}</span>
              {right && <Check className="h-4 w-4 shrink-0 text-emerald-700" aria-label="in the right place" />}
              <span className="flex shrink-0 gap-1">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0 || solved} className="rounded-md p-2 text-gray-600 hover:bg-gray-100 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-ring" aria-label={`Move “${item}” up`}>
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === order.length - 1 || solved} className="rounded-md p-2 text-gray-600 hover:bg-gray-100 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-ring" aria-label={`Move “${item}” down`}>
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </button>
              </span>
            </li>
          );
        })}
      </ol>
      {!solved && (
        <Button
          className="mt-3"
          size="sm"
          onClick={() => {
            setChecked(true);
            const n = order.filter((x, i) => x === sc.items[i]).length;
            onAnswer(n === order.length ? { ok: true, text: "That's the order." } : { ok: false, text: `${n} of ${order.length} are in the right place. ${sc.hint}` });
          }}
          data-testid="scenario-check"
        >
          Check the order
        </Button>
      )}
    </div>
  );
}

function MatchBody({ sc, solved, onAnswer }: Body<"match">) {
  const options = useMemo(() => shuffled([...new Set(sc.pairs.map((p) => p.right))], seedOf(sc.id)), [sc]);
  const [picks, setPicks] = useState<string[]>(solved ? sc.pairs.map((p) => p.right) : sc.pairs.map(() => ""));
  const [checked, setChecked] = useState(solved);
  const base = useId();
  return (
    <div>
      <ul className="space-y-2.5">
        {sc.pairs.map((p, i) => {
          const right = checked && picks[i] === p.right;
          const wrong = checked && !right;
          return (
            <li key={p.left} className={cn("grid gap-1.5 rounded-xl border px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center sm:gap-3", right ? "border-emerald-300 bg-success-soft" : wrong ? "border-[#F39A3C]/60 bg-warning-soft" : "border-gray-200")}>
              <label htmlFor={`${base}-${i}`} className="text-[15px] text-gray-900">
                {p.left}
              </label>
              <span className="flex items-center gap-2">
                <select
                  id={`${base}-${i}`}
                  value={picks[i]}
                  disabled={solved}
                  onChange={(e) => {
                    const next = [...picks];
                    next[i] = e.target.value;
                    setPicks(next);
                    setChecked(false);
                  }}
                  className="min-h-10 w-full min-w-0 rounded-lg border border-gray-300 bg-white px-2.5 text-sm focus-visible:outline-2 focus-visible:outline-ring"
                  data-testid="scenario-match-select"
                >
                  <option value="">Choose …</option>
                  {options.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
                {right && <Check className="h-4 w-4 shrink-0 text-emerald-700" aria-label="right" />}
                {wrong && <X className="h-4 w-4 shrink-0 text-[#B4610E]" aria-label="not this one" />}
              </span>
            </li>
          );
        })}
      </ul>
      {!solved && (
        <Button
          className="mt-3"
          size="sm"
          disabled={picks.some((x) => !x)}
          onClick={() => {
            setChecked(true);
            const n = sc.pairs.filter((p, i) => picks[i] === p.right).length;
            onAnswer(n === sc.pairs.length ? { ok: true, text: "All matched." } : { ok: false, text: `${n} of ${sc.pairs.length} match. ${sc.hint}` });
          }}
          data-testid="scenario-check"
        >
          Check my answers
        </Button>
      )}
    </div>
  );
}

function HotspotBody({ sc, shot, solved, onAnswer }: Body<"hotspot"> & { shot: ShotData }) {
  const [picked, setPicked] = useState<number | null>(solved ? sc.answer : null);
  const done = picked === sc.answer;
  return (
    <div>
      <p className="mb-2 text-sm text-gray-600">Tap a numbered area. (Real screenshot, demo data.)</p>
      <div className="relative overflow-hidden rounded-xl border border-gray-200 bg-white shadow-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={shot.src} srcSet={`${shot.srcSm} ${Math.round(shot.width / 2)}w, ${shot.src} ${shot.width}w`} sizes="(min-width: 1024px) 720px, 100vw" alt="" width={shot.width} height={shot.height} loading="lazy" decoding="async" className="block h-auto w-full" />
        {shot.marks.map((m) => {
          const isPicked = picked === m.n;
          const ok = isPicked && m.n === sc.answer;
          return (
            <button
              key={m.n}
              type="button"
              disabled={done}
              onClick={() => {
                setPicked(m.n);
                onAnswer(m.n === sc.answer ? { ok: true, text: sc.right } : { ok: false, text: sc.feedback[m.n] ?? "Not this one." });
              }}
              className={cn(
                "group absolute rounded-md outline-2 outline-offset-2 transition-colors focus-visible:outline-solid focus-visible:outline-ring",
                ok ? "bg-emerald-400/20 outline-solid outline-emerald-600" : isPicked ? "bg-[#F39A3C]/20 outline-dashed outline-[#F39A3C]" : "outline-dashed outline-esn/50 hover:bg-esn/10"
              )}
              style={{ left: `${m.x}%`, top: `${m.y}%`, width: `${Math.max(m.w, 4)}%`, height: `${Math.max(m.h, 3)}%` }}
              aria-label={`Area ${m.n}: ${m.label}`}
              aria-pressed={isPicked}
              data-testid={`hotspot-${m.n}`}
            >
              <span className={cn("absolute left-0 top-0 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-xs font-bold text-white shadow-md ring-2 ring-white", ok ? "bg-emerald-600" : isPicked ? "bg-[#D97A16]" : "bg-esn")} aria-hidden="true">
                {m.n}
              </span>
            </button>
          );
        })}
      </div>
      {done && (
        <ol className="mt-3 space-y-1 text-sm text-gray-700">
          {shot.marks.map((m) => (
            <li key={m.n} className={cn("flex gap-2", m.n === sc.answer && "font-semibold text-gray-900")}>
              <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-esn text-[11px] font-bold text-white" aria-hidden="true">
                {m.n}
              </span>
              {m.label}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
