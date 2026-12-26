"use client";

// Reactions on a public note (spec "Reactions"): heart, clap, laugh,
// sparkle as icons, toggled with an optimistic count, aria-pressed and the
// name "Heart, 9". Who reacted: a list on hover (mouse) or long-press
// (touch), loaded once per note. Authors see the counts only.
import { callAction } from "@/lib/clientAction";
import { useEffect, useRef, useState, useTransition } from "react";
import { Heart, Laugh, PartyPopper, SmilePlus, Sparkles, type LucideIcon } from "lucide-react";
import { toggleSugarReaction } from "@/app/actions/sugar";
import { useFeedback } from "@/components/Feedback";
import { supabase } from "@/lib/supabase/client";
import { loadSugarReactors, SUGAR_REACTIONS, type SugarReactionKind } from "@/lib/sugar/load";
import { REACTION_LABELS, reactionName, toggleReaction } from "@/lib/sugar/ui";
import { cn } from "@/lib/utils";

export const REACTION_ICONS: Record<SugarReactionKind, { icon: LucideIcon; color: string }> = {
  heart: { icon: Heart, color: "#EC008C" },
  clap: { icon: PartyPopper, color: "#C2410C" },
  laugh: { icon: Laugh, color: "#2E3192" },
  sparkle: { icon: Sparkles, color: "#B45309" },
};

type Reactors = Record<SugarReactionKind, string[]>;

export interface ReactionState {
  reactions: Record<SugarReactionKind, number>;
  mine: SugarReactionKind[];
}

/**
 * One note's reactions, shared by its card and its open view. Starts from
 * the server's counts and takes them over again whenever the server sends
 * new ones (after a refresh), so the optimistic count never sticks.
 */
export function useReactionState(initial: Record<SugarReactionKind, number> | null, mine: SugarReactionKind[]) {
  const fresh = (): ReactionState => ({ reactions: initial ?? { heart: 0, clap: 0, laugh: 0, sparkle: 0 }, mine });
  const key = JSON.stringify([initial, mine]);
  const [state, setState] = useState<ReactionState>(fresh);
  const [seen, setSeen] = useState(key);
  if (seen !== key) {
    // React's pattern for state derived from props: adjust during render.
    setSeen(key);
    setState(fresh());
  }
  return [state, setState] as const;
}

export function Reactions({
  noteId,
  state,
  setState,
  canReact,
}: {
  noteId: string;
  state: ReactionState;
  setState: (s: ReactionState) => void;
  canReact: boolean;
}) {
  const [more, setMore] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const focusKind = useRef<SugarReactionKind | null>(null);
  // Keyboard users land on the first reaction "+" revealed.
  useEffect(() => {
    if (!more || !focusKind.current) return;
    box.current?.querySelector<HTMLElement>(`[data-testid="react-${focusKind.current}"]`)?.focus();
    focusKind.current = null;
  }, [more]);
  const [popped, setPopped] = useState<{ kind: SugarReactionKind; n: number; up: boolean } | null>(null);
  const [, startTransition] = useTransition();
  const { toast } = useFeedback();
  const [who, setWho] = useState<{ kind: SugarReactionKind; names: string[] | null } | null>(null);
  const cache = useRef<Reactors | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  // A tap anywhere closes the list (after a long-press there is no mouseleave).
  const open = who !== null;
  useEffect(() => {
    if (!open) return;
    const close = () => setWho(null);
    const t = setTimeout(() => document.addEventListener("pointerdown", close), 0);
    return () => {
      clearTimeout(t);
      document.removeEventListener("pointerdown", close);
    };
  }, [open]);

  async function showWho(kind: SugarReactionKind) {
    setWho({ kind, names: cache.current?.[kind] ?? null });
    if (!cache.current) {
      try {
        const rows = await loadSugarReactors(supabase, noteId);
        const by: Reactors = { heart: [], clap: [], laugh: [], sparkle: [] };
        for (const r of rows) by[r.kind].push(r.name);
        cache.current = by;
        setWho((w) => (w ? { kind: w.kind, names: by[w.kind] } : w));
      } catch {
        setWho((w) => (w ? { kind: w.kind, names: [] } : w));
      }
    }
  }

  function hideWho() {
    if (timer.current) clearTimeout(timer.current);
    setWho(null);
  }

  function toggle(kind: SugarReactionKind) {
    if (longPressed.current) {
      longPressed.current = false;
      return;
    }
    const before = state;
    setState(toggleReaction(state.reactions, state.mine, kind));
    setPopped((p) => ({ kind, n: (p?.n ?? 0) + 1, up: !state.mine.includes(kind) }));
    cache.current = null;
    startTransition(async () => {
      const r = await callAction(() => toggleSugarReaction({ noteId, kind }));
      if (!r.ok) {
        setState(before);
        toast(r.message, { tone: "error" });
      }
    });
  }

  // Compact: the heart and the reactions someone used; the others behind "+".
  const used = SUGAR_REACTIONS.filter((k) => state.reactions[k] > 0 || state.mine.includes(k));
  const kinds = canReact ? (more ? SUGAR_REACTIONS : SUGAR_REACTIONS.filter((k) => k === "heart" || used.includes(k))) : used;
  const hiddenKinds = canReact && !more ? SUGAR_REACTIONS.filter((k) => !kinds.includes(k)) : [];
  if (!kinds.length) return null;

  return (
    <div ref={box} className="relative flex flex-wrap gap-1.5" data-testid="reactions">
      {kinds.map((kind) => {
        const { icon: Icon, color } = REACTION_ICONS[kind];
        const count = state.reactions[kind];
        const on = state.mine.includes(kind);
        const pop = popped?.kind === kind ? popped : null;
        const body = (
          <>
            <span key={pop ? `i${pop.n}` : "i"} className={cn("inline-flex", pop?.up && "sugar-pop")}>
              <Icon className="h-3.5 w-3.5" style={{ color }} fill={on && kind === "heart" ? color : "none"} strokeWidth={on ? 2.6 : 2.2} aria-hidden="true" />
            </span>
            <span className="inline-flex overflow-hidden tabular-nums" aria-hidden="true">
              <span key={pop ? `c${pop.n}` : "c"} className={pop ? "sugar-tick" : undefined} style={pop && !pop.up ? ({ ["--tick-from" as string]: "60%" } as React.CSSProperties) : undefined}>
                {count}
              </span>
            </span>
          </>
        );
        const hover = {
          onMouseEnter: () => {
            if (count > 0) timer.current = setTimeout(() => void showWho(kind), 350);
          },
          onMouseLeave: hideWho,
        };
        if (!canReact) {
          return (
            <span key={kind} className="flex min-h-7 items-center gap-1 rounded-full bg-white/80 px-2.5 py-1 text-xs font-semibold text-gray-900" role="img" aria-label={reactionName(kind, count)} {...hover}>
              {body}
            </span>
          );
        }
        return (
          <button
            key={kind}
            type="button"
            aria-pressed={on}
            aria-label={reactionName(kind, count)}
            onClick={() => toggle(kind)}
            onPointerDown={(e) => {
              if (e.pointerType !== "touch" || count === 0) return;
              longPressed.current = false;
              timer.current = setTimeout(() => {
                longPressed.current = true;
                void showWho(kind);
              }, 500);
            }}
            onPointerUp={() => timer.current && clearTimeout(timer.current)}
            onPointerCancel={hideWho}
            onContextMenu={(e) => e.preventDefault()}
            className={cn(
              "flex min-h-7 select-none items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-gray-900 transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
              on ? "bg-white ring-2 ring-gray-900/70" : "bg-white/80 hover:bg-white"
            )}
            data-testid={`react-${kind}`}
            {...hover}
          >
            {body}
          </button>
        );
      })}
      {hiddenKinds.length > 0 && (
        <button
          type="button"
          onClick={() => {
            focusKind.current = hiddenKinds[0] ?? null;
            setMore(true);
          }}
          aria-label={`More reactions: ${hiddenKinds.map((k) => REACTION_LABELS[k]).join(", ")}`}
          className="flex min-h-7 items-center rounded-full bg-white/60 px-2 py-1 text-gray-500 transition-colors hover:bg-white hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
          data-testid="more-reactions"
        >
          <SmilePlus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
      {who && (
        <div role="tooltip" className="absolute bottom-full left-0 z-20 mb-1.5 max-w-60 rounded-lg bg-gray-900 px-3 py-2 text-xs text-white shadow-lg" onClick={hideWho} data-testid="reactors">
          <p className="font-semibold">{REACTION_LABELS[who.kind]}</p>
          {who.names === null ? <p>Loading…</p> : who.names.length ? <p>{who.names.join(", ")}</p> : <p>Nobody yet</p>}
        </div>
      )}
    </div>
  );
}
