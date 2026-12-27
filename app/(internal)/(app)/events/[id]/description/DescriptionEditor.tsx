"use client";

import { callAction } from "@/lib/clientAction";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { CopyFor } from "@/components/CopyFor";
import { LinksField } from "@/components/LinksField";
import { supabase } from "@/lib/supabase/client";
import {
  CONFIG,
  ESN_OBJECTIVES,
  STEP_IDS,
  changedSteps,
  ESN_TYPES,
  applyEsnDefaults,
  coerceFields,
  esnType,
  esnObjectiveIds,
  formatCount,
  formatPrice,
  isDraftEmpty,
  fromTemplate,
  renderDescription,
  validateAll,
  type DescriptionFields,
  type StepId,
} from "@/lib/description/template";
import { searchTemplates, type SearchEntry } from "@/lib/description/search";
import { ACCESS_LABELS, ESN_RATINGS, RATING_LABELS, SUSTAIN_LABELS, esnGoal, parseRatings } from "@/lib/esn/formData";
import { Alert, Badge, Button, Card, CardContent, CardHeader, CardTitle, Field, Input, Select, Textarea, buttonVariants } from "@/components/ui";
import { describeError, useAction } from "@/components/ActionButton";
import { reviewDescription, saveDescription, submitDescription } from "@/app/actions/descriptions";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/dates";
import { eventDateMismatch } from "@/lib/description/prefill";
import { DueLabel } from "@/components/status";
import { AlertCircle, ArrowRight, Calculator, CalendarClock, Check, CheckCircle2, FileText, LayoutList, Lightbulb, Loader2, MessageSquareWarning, PencilLine, Search, Send, Sparkles, Users } from "lucide-react";
import { RoomRequests } from "@/components/rooms/RoomRequests";
import { PricingPanel } from "@/components/budget/PricingPanel";
import { updateEvent } from "@/app/actions/planning";
import { BUDGET_STATUS, postPriceFields, type BudgetStatus, type EventBudget, type RoomRequest } from "@/lib/eventPlanning";
import type { EventAddress } from "@/lib/address";
import type { EventMeeting } from "@/lib/meeting";
import { RiskNotice } from "@/components/attendance/RiskNotice";
import { VenueFields } from "./VenueFields";
import { SortingBar, type Sorting } from "./SortingBar";
import { SeriesTextDialog, SeriesTextQuestion } from "@/components/SeriesText";
import type { Category } from "@/lib/formats";

type Status = "draft" | "submitted" | "changes_requested" | "approved" | "published" | string;

const STATUS: Record<string, { label: string; tone: "gray" | "blue" | "amber" | "green" | "purple" }> = {
  draft: { label: "Draft", tone: "gray" },
  submitted: { label: "Waiting for Comms review", tone: "blue" },
  changes_requested: { label: "Changes requested", tone: "amber" },
  approved: { label: "Approved – going to the Chat space", tone: "green" },
  published: { label: "Published", tone: "purple" },
};

const STEP_TITLES: Record<StepId, string> = { basics: "Basics", intro: "Intro", program: "Programme", extras: "Details", esn: "For ESN Activities", pricing: "Pricing" };
/** The stages of the editor (round 2026-12-19): one at a time instead of one long page. Pricing since 2026-12-20. */
type Stage = StepId | "handoff";
const STAGES: Stage[] = ["basics", "intro", "program", "extras", "esn", "pricing", "handoff"];
const STAGE_TITLES: Record<Stage, string> = { ...STEP_TITLES, esn: "ESN Activities", handoff: "Comms hand-off" };
/** The steps that make up the published text (left); "esn" sits below the preview. */
const TEXT_STEPS: StepId[] = ["basics", "intro", "program", "extras"];

/** A step's number before its title (redesign 2026-11-08): the post's four parts, then ESN Activities, Pricing and the hand-off. */
function StepNumber({ n, done = false }: { n: number; done?: boolean }) {
  return (
    <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold", done ? "bg-emerald-500 text-white" : "bg-esn/10 text-esn")} aria-hidden="true">
      {n}
    </span>
  );
}
const AUTOSAVE_MS = 800;

interface Props {
  eventId: string;
  viewer: { name: string; email: string };
  initial: {
    fields: DescriptionFields;
    exists: boolean;
    version: number;
    status: Status;
    publishedAt: string | null;
    publishRequested: boolean;
    approvedBy: string | null;
  };
  can: { submit: boolean; review: boolean; hasSpace: boolean };
  pool: SearchEntry[];
  templates: Record<string, DescriptionFields>;
  /** The last published run of this event's format, offered first. */
  lastRun?: { eventId: string; format: string; date: string } | null;
  /** Its series and the text that keeps for new runs, offered before the last run's (2026-12-27). */
  series?: { id: string; name: string; text: DescriptionFields | null; updated: string | null; canSave: boolean; /** Approved since anybody decided about the text: ask whether new runs start from this one. */ ask: boolean } | null;
  /** The event's category and format, shown above the description. */
  sorting?: Sorting;
  reviews: Array<{ id: string; reviewer: string; decision: string; comment: string; when: string }>;
  /** The event's venue name and address (the venue fields start from them). */
  place: { location: string; address: EventAddress | null; meeting: EventMeeting | null; canSaveEvent: boolean };
  /** The last review when it asked for changes, with the version it saw (null: not kept). */
  lastRequest: { reviewer: string; comment: string; when: string; fields: DescriptionFields | null } | null;
  /** Finance's decision on the event's budget (null: none proposed); Comms approves only after Finance (round 2026-12-19). */
  budgetStatus?: BudgetStatus | null;
  /** University rooms requested from HR, and whether this viewer may ask for one. */
  rooms?: { list: RoomRequest[]; canRequest: boolean; defaultStart: string; defaultEnd: string; defaultPeople: number | null };
  /** When the event starts (ISO): the post says so when its date is another one (the event moved). */
  startsAt: string;
  /** People signed in already: the risk notice they agreed to cannot change (guard_risk_notice). */
  riskLocked?: boolean;
  /** The stage to open with (`?stage=pricing` from the overview's "Change the pricing"); unknown names are ignored. */
  initialStage?: string;
  /** The pricing sent to Finance (the event's budget) and the participants – the event's capacity (round 2026-12-20). */
  /** The month's description deadline (null: none): a pill by the status while the OC still has to send it. */
  deadline?: { iso: string; now: number } | null;
  pricing?: { budget: EventBudget | null; canEdit: boolean; canReview: boolean; chatUrl: string | null; capacity: number | null; big?: boolean; trip?: boolean };
}

export function DescriptionEditor({ eventId, viewer, initial, can, pool, templates, lastRun, series = null, sorting, reviews, place, lastRequest, budgetStatus = null, rooms, riskLocked = false, startsAt, initialStage, pricing, deadline = null }: Props) {
  const [fields, setFields] = useState(initial.fields);
  const [status, setStatus] = useState<Status>(initial.status);
  // "new": no description yet – the fields are prefilled from the event and
  // saved together with the first edit (nothing is unsaved before that).
  const [saveState, setSaveState] = useState<"new" | "saved" | "saving" | "dirty" | "error">(initial.exists ? "saved" : "new");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [others, setOthers] = useState<string[]>([]);
  // A new description starts with one question – start from a previous event, or empty? – and nothing
  // else; once answered the picker is gone for good (round 2026-12-19: it was looked at once, then in the way).
  const [showTemplates, setShowTemplates] = useState(!initial.exists && (pool.length > 0 || !!series?.text));
  const dirty = useRef<Set<keyof DescriptionFields>>(new Set());
  const prefillPending = useRef(!initial.exists);
  const fieldsRef = useRef(fields);
  const version = useRef(initial.version);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [, startSave] = useTransition();
  const { run, pending, error, confirm } = useAction();
  const [comment, setComment] = useState("");

  useEffect(() => {
    fieldsRef.current = fields;
  }, [fields]);

  const rendered = useMemo(() => renderDescription(fields), [fields]);
  const validation = useMemo(() => validateAll(fields), [fields]);
  const suggestedGoal = useMemo(() => esnGoal(fields), [fields]);
  const typeRatings = ESN_RATINGS[fields.esnType] ?? { access: [2, 2, 2, 1], sustain: [1, 2] };
  const length = rendered.chat.length;

  // ── Autosave: the changed fields only, merged on the server ───────────────
  function flush() {
    if (!dirty.current.size) return;
    const keys = [...dirty.current];
    dirty.current.clear();
    const patch = Object.fromEntries(keys.map((k) => [k, fieldsRef.current[k]]));
    setSaveState("saving");
    startSave(async () => {
      const r = await callAction(() => saveDescription({ event_id: eventId, patch }));
      if (!r.ok) {
        keys.forEach((k) => dirty.current.add(k));
        setSaveState("error");
        setSaveError(describeError(r));
        return;
      }
      version.current = r.data.version;
      setStatus(r.data.status);
      setSaveError(null);
      setSaveState(dirty.current.size ? "dirty" : "saved");
    });
  }

  /** The first edit of a new description also saves the prefilled fields. */
  function takePrefill() {
    if (!prefillPending.current) return;
    prefillPending.current = false;
    (Object.keys(fieldsRef.current) as Array<keyof DescriptionFields>).forEach((k) => dirty.current.add(k));
  }

  function change<K extends keyof DescriptionFields>(key: K, value: DescriptionFields[K]) {
    takePrefill();
    setFields((f) => {
      let next = { ...f, [key]: value };
      if (key === "esnType") {
        next = applyEsnDefaults(next, f.esnType);
        dirty.current.add("esnObjectives");
      }
      return next;
    });
    dirty.current.add(key);
    setSaveState("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, AUTOSAVE_MS);
  }

  /**
   * The category changed above: an ESN activity type nobody touched (empty,
   * or still the old category's) follows the new one, with its objectives.
   * A description not saved yet only changes on the page.
   */
  function followCategory(from: Category | undefined, to: Category | undefined) {
    const next = to?.esn_type;
    if (!next || !esnType(next)) return;
    const current = fieldsRef.current.esnType;
    if (current === next || (current && current !== from?.esn_type)) return;
    if (prefillPending.current) setFields((f) => applyEsnDefaults({ ...f, esnType: next }, f.esnType));
    else change("esnType", next);
  }

  // Save before leaving the page: closing or reloading it, hiding the tab (a phone switching apps), and
  // leaving through a link in the app – that last one used to drop what was typed in the last 800 ms
  // (fix 2026-12-22, found by meeting.spec.ts on the slower CI machine).
  useEffect(() => {
    const save = () => flush();
    const hidden = () => document.visibilityState === "hidden" && flush();
    window.addEventListener("beforeunload", save);
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("beforeunload", save);
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", hidden);
      if (timer.current) clearTimeout(timer.current);
      flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- flush reads refs only
  }, []);

  // ── Others' edits (realtime) and who else is editing (presence) ──────────
  useEffect(() => {
    const channel = supabase
      .channel(`description:${eventId}`, { config: { presence: { key: viewer.email } } })
      .on("postgres_changes", { event: "*", schema: "public", table: "descriptions", filter: `event_id=eq.${eventId}` }, (payload) => {
        const row = payload.new as { version?: number; fields?: unknown; status?: string; updated_by?: string };
        if (!row?.version || row.version <= version.current) return;
        version.current = row.version;
        if (row.status) setStatus(row.status);
        if (row.updated_by === viewer.email) return;
        const remote = coerceFields(row.fields);
        // Keep what this editor is still typing; take everything else.
        setFields((f) => {
          const next = { ...f };
          for (const k of Object.keys(remote) as Array<keyof DescriptionFields>) {
            if (!dirty.current.has(k)) (next as Record<string, unknown>)[k] = remote[k];
          }
          return next;
        });
      })
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<{ name: string }>();
        setOthers(
          Object.entries(state)
            .filter(([key]) => key !== viewer.email)
            .map(([, metas]) => metas[0]?.name ?? "Someone")
        );
      })
      .subscribe(async (s) => {
        if (s === "SUBSCRIBED") await channel.track({ name: viewer.name });
      });
    return () => {
      supabase.removeChannel(channel);
    };
  }, [eventId, viewer.email, viewer.name]);

  // ── Templates ─────────────────────────────────────────────────────────────
  const [query, setQuery] = useState("");
  const [expand, setExpand] = useState<string | undefined>();
  const results = useMemo(() => searchTemplates(pool, query, eventId, expand), [pool, query, eventId, expand]);

  /**
   * "Start with an empty description": saved at once, so the question does not come back – before,
   * only typing in the post saved it, and the participants, room or pricing (saved elsewhere) did not.
   */
  function startEmpty() {
    takePrefill();
    setShowTemplates(false);
    setSaveState("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 50);
  }

  async function applyTemplate(t: DescriptionFields | null | undefined, name: string) {
    if (!t) return;
    // On the start screen nothing is written yet: no question.
    if (
      !showTemplates &&
      !(await confirm({
        title: `Use the description of ${name}?`,
        body: "It replaces the current text. Date, time, place and price stay as they are. Change what is different this time before submitting.",
        confirmLabel: "Replace the text",
        danger: !isDraftEmpty(fieldsRef.current),
      }))
    )
      return;
    const next = fromTemplate(t, fieldsRef.current, riskLocked);
    prefillPending.current = false;
    setFields(next);
    (Object.keys(next) as Array<keyof DescriptionFields>).forEach((k) => dirty.current.add(k));
    setShowTemplates(false);
    setSaveState("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 50);
  }

  // The post's prices and the pricing's (usability review #4; since 2026-12-20 from the pricing, not typed):
  // a post written before the pricing changed says so, with a button.
  const postPriceLine = fields.price.trim() ? (formatPrice(fields.price, "", fields.esncardPrice).value ?? "") : "";
  const savedBudget = pricing?.budget ?? null;
  const pricingPost = savedBudget && savedBudget.priceCents !== null ? postPriceFields(savedBudget.priceCents, savedBudget.esncardPriceCents) : null;
  const pricingLine = pricingPost ? (formatPrice(pricingPost.price, "", pricingPost.esncardPrice).value ?? "") : "";
  // The event moved after the post was written (2026-12-26).
  const eventDate = fields.dateIso ? eventDateMismatch(fields, startsAt) : null;
  const pricingDiffers = !!pricingPost && postPriceLine !== pricingLine;

  // What changed since Comms asked for changes (usability review #17).
  const changed = useMemo(() => new Set(lastRequest?.fields ? changedSteps(lastRequest.fields, fields) : []), [lastRequest, fields]);
  const openErrors = STEP_IDS.flatMap((step) => validation.errors[step].map((e) => ({ step, e })));
  const reviewing = can.review && status === "submitted";
  const showRequest = !!lastRequest && (status === "submitted" || status === "changes_requested");
  const budgetOk = budgetStatus === "approved";

  // One stage at a time (round 2026-12-19); reviewers see all on one page.
  const [allOnOnePage, setAllOnOnePage] = useState(can.review && !can.submit);
  const [stage, setStage] = useState<Stage>(() =>
    STAGES.includes(initialStage as Stage) ? (initialStage as Stage) : ["submitted", "approved", "published"].includes(initial.status) ? "handoff" : "basics"
  );
  const shows = (s: Stage) => allOnOnePage || stage === s;
  const stageIndex = STAGES.indexOf(stage);
  // Stages without anything left to fix (the hand-off once Comms approved), for the stepper's progress.
  const stagesDone = STAGES.filter((x) => (x === "handoff" ? status === "approved" || status === "published" : validation.errors[x].length === 0)).length;
  const goTo = (s: Stage) => {
    flush();
    setStage(s);
  };
  // A new stage starts at the same place every time (2026-12-21; a smooth scroll while the content swapped landed
  // anywhere): only when the form's top is out of view, instantly and before the new stage paints.
  const shownStage = useRef(stage);
  useLayoutEffect(() => {
    if (shownStage.current === stage) return;
    shownStage.current = stage;
    const top = document.getElementById("description")?.getBoundingClientRect().top;
    if (top !== undefined && top < 0) window.scrollTo({ top: window.scrollY + top - 16, behavior: "instant" });
  }, [stage]);
  const pickError = (s: StepId) => {
    if (allOnOnePage) document.getElementById(`step-${s}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    else goTo(s);
  };
  const [universityRoom, setUniversityRoom] = useState(() => (rooms?.list ?? []).some((r) => r.status !== "cancelled"));
  const roomLocked = (rooms?.list ?? []).some((r) => r.status === "requested" || r.status === "booked");
  const roomBooked = (rooms?.list ?? []).some((r) => r.status === "booked");

  // How many participants: the event's capacity, typed once in Basics and used by the room
  // request, the pricing and sign-ups (round 2026-12-20).
  const [capacity, setCapacity] = useState(pricing?.capacity ? String(pricing.capacity) : "");
  const savedCapacity = useRef(pricing?.capacity ?? null);
  const capacityN = /^\d+$/.test(capacity.trim()) && Number(capacity) > 0 ? Number(capacity) : null;
  const capacityError = capacity.trim() && capacityN === null ? "A whole number, e.g. 30." : null;
  function saveCapacity() {
    if (!place.canSaveEvent || capacityError || capacityN === savedCapacity.current) return;
    savedCapacity.current = capacityN;
    run(updateEvent, { id: eventId, capacity: capacityN });
  }

  function approve() {
    run(reviewDescription, { event_id: eventId, decision: "approved", comment }, () => setStatus("approved"), budgetOk ? "Approved – it goes to the Chat space by itself." : "Approved – it goes to the Chat space once Finance approves the pricing.");
  }
  function requestChanges() {
    run(reviewDescription, { event_id: eventId, decision: "changes_requested", comment }, () => setStatus("changes_requested"), "Sent back to the OC with your comment.");
  }

  // Approved but the price not yet: the post waits for Finance (round 2026-12-20).
  const st = status === "approved" && !budgetOk ? { label: "Approved – waiting for Finance", tone: "blue" as const } : (STATUS[status] ?? STATUS.draft);
  const tooLong = length > CONFIG.MAX_CHARS;
  const text = (key: keyof DescriptionFields, label: string, opts: { area?: boolean; hint?: string; placeholder?: string; rows?: number } = {}) => (
    <Field label={label} htmlFor={`f-${key}`} hint={opts.hint}>
      {opts.area ? (
        <Textarea id={`f-${key}`} rows={opts.rows ?? 4} value={String(fields[key] ?? "")} placeholder={opts.placeholder} onChange={(e) => change(key, e.target.value as never)} onBlur={flush} />
      ) : (
        <Input id={`f-${key}`} value={String(fields[key] ?? "")} placeholder={opts.placeholder} onChange={(e) => change(key, e.target.value as never)} onBlur={flush} />
      )}
    </Field>
  );


  const esnCard = (
        <Card data-testid="esn-details" id="step-esn" className={cn("scroll-mt-40", changed.has("esn") && "ring-2 ring-esn/40")}>
          <CardHeader>
            <StepNumber n={STAGES.indexOf("esn") + 1} />
            <CardTitle>{STEP_TITLES.esn}</CardTitle>
            {changed.has("esn") && <Badge tone="blue">Changed since the review</Badge>}
            {validation.errors.esn.length > 0 && <Badge tone="amber">{validation.errors.esn.length} to fix</Badge>}
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-gray-500">Not part of the post above – the executive board needs it to register the event on activities.esn.org. Changing only these keeps the review.</p>
                  <Field label="Activity type" htmlFor="f-esnType">
                    <Select id="f-esnType" value={fields.esnType} onChange={(e) => change("esnType", e.target.value)}>
                      <option value="">Choose …</option>
                      {ESN_TYPES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <fieldset>
                    <legend className="text-sm font-medium text-gray-700 mb-1">Objectives</legend>
                    <div className="grid sm:grid-cols-2 gap-1 text-xs">
                      {ESN_OBJECTIVES.map(([value, label]) => {
                        const ids = esnObjectiveIds(fields);
                        return (
                          <label key={value} className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={ids.includes(value)}
                              onChange={(e) => change("esnObjectives", (e.target.checked ? [...ids, value] : ids.filter((x) => x !== value)).join(","))}
                            />
                            {label}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
            <Field label="Goal of the event" htmlFor="f-esnGoal" hint="1–3 sentences: what should participants get out of it?">
              <Textarea id="f-esnGoal" rows={3} value={fields.esnGoal} onChange={(e) => change("esnGoal", e.target.value)} onBlur={flush} />
            </Field>
            {!fields.esnGoal.trim() && suggestedGoal && (
              <button type="button" className="text-xs text-esn hover:underline" onClick={() => change("esnGoal", suggestedGoal)}>
                Use “{suggestedGoal.slice(0, 80)}{suggestedGoal.length > 80 ? "…" : ""}” (from the hook and intro)
              </button>
            )}
            <fieldset className="grid gap-2 sm:grid-cols-2">
              <legend className="mb-1 text-sm font-medium text-gray-700">Accessibility and sustainability</legend>
              {[...ACCESS_LABELS.map((label, i) => ({ key: "esnAccess" as const, n: 4, i, label })), ...SUSTAIN_LABELS.map((label, i) => ({ key: "esnSustain" as const, n: 2, i, label }))].map((r) => {
                const current = parseRatings(fields[r.key], r.n) ?? (r.key === "esnAccess" ? typeRatings.access : typeRatings.sustain);
                return (
                  <Field key={`${r.key}-${r.i}`} label={r.label} htmlFor={`f-${r.key}-${r.i}`}>
                    <Select
                      id={`f-${r.key}-${r.i}`}
                      value={String(current[r.i])}
                      onChange={(e) => change(r.key, current.map((v, j) => (j === r.i ? Number(e.target.value) : v)).join(","))}
                    >
                      {RATING_LABELS.map((l, v) => (
                        <option key={l} value={v}>
                          {l}
                        </option>
                      ))}
                    </Select>
                  </Field>
                );
              })}
            </fieldset>
            {validation.errors.esn.map((e) => (
              <p key={e} className="text-xs text-red-600">
                {e}
              </p>
            ))}
          </CardContent>
        </Card>
  );
  const pricingCard = (
    <Card data-testid="pricing" id="step-pricing" className={cn("scroll-mt-40", changed.has("pricing") && "ring-2 ring-esn/40")}>
      <CardHeader>
        <StepNumber n={STAGES.indexOf("pricing") + 1} done={budgetOk && validation.errors.pricing.length === 0} />
        <CardTitle>Pricing</CardTitle>
        {changed.has("pricing") && <Badge tone="blue">Changed since the review</Badge>}
        {validation.errors.pricing.length > 0 && <Badge tone="amber">{validation.errors.pricing.length} to fix</Badge>}
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs text-gray-500">What it costs participants and why. Finance approves it before Comms publishes the post; saving also writes the post&apos;s price line below.</p>
        {pricing && (
          <PricingPanel
            eventId={eventId}
            budget={pricing.budget}
            canEdit={pricing.canEdit}
            canReview={pricing.canReview}
            big={pricing.big}
            trip={pricing.trip}
            chatUrl={pricing.chatUrl}
            participants={capacityN}
            onEditParticipants={() => {
              goTo("basics");
              setTimeout(() => document.getElementById("f-capacity")?.focus(), 300);
            }}
            onPostPrice={(price, card) => {
              // Only while the post is being written: a submitted or published post would need a new
              // review – the note below offers to take the pricing over.
              if (status !== "draft" && status !== "changes_requested") return;
              change("price", price);
              change("esncardPrice", card);
            }}
          />
        )}
        <div className="space-y-2 border-t border-gray-100 pt-3" data-testid="post-price">
          <p className="text-sm font-medium text-gray-700">In the post</p>
          {/* The prices come from the pricing, never typed twice (round 2026-12-20); only the note is free text. */}
          <p className="rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm" data-testid="post-price-line">
            💸 {postPriceLine || <span className="text-gray-500">set by the pricing above</span>}
          </p>
          {text("priceNote", "Note after the price (optional)", { placeholder: "drinks included", hint: "One note, shown in brackets – also for free events." })}
          {pricingDiffers && pricingPost && (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900" role="status" data-testid="price-mismatch">
              The post says <strong>{postPriceLine || "nothing"}</strong>, the pricing says <strong>{pricingLine}</strong>.{" "}
              <button
                type="button"
                className="font-semibold underline"
                onClick={() => {
                  change("price", pricingPost.price);
                  change("esncardPrice", pricingPost.esncardPrice);
                }}
              >
                Use the pricing in the post
              </button>
              {(status === "submitted" || status === "approved" || status === "published") && " (it then needs Comms' review again)"}
            </div>
          )}
          {validation.errors.pricing.map((e) => (
            <p key={e} className="text-xs text-red-600">
              {e}
            </p>
          ))}
        </div>
      </CardContent>
    </Card>
  );
  const handoffCard = (
        <Card id="step-handoff" className="scroll-mt-40">
          <CardHeader>
            <StepNumber n={STAGES.indexOf("handoff") + 1} done={status === "approved" || status === "published"} />
            <CardTitle>Comms hand-off</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {showRequest && lastRequest && (
              <Alert tone={status === "changes_requested" ? "warning" : "info"} data-testid="last-request-details">
                <p>
                  <strong>Changes requested</strong> by {lastRequest.reviewer}, {lastRequest.when}
                  {lastRequest.comment && <>: “{lastRequest.comment}”</>}
                </p>
                <p className="mt-1 text-xs">
                  {!lastRequest.fields
                    ? "The version Comms saw is not kept, so changes can't be shown."
                    : changed.size
                      ? `Changed since: ${[...changed].map((s) => STEP_TITLES[s]).join(", ")} (marked in each stage).`
                      : "Nothing changed since then yet."}
                </p>
              </Alert>
            )}
            {initial.publishedAt && <p className="text-gray-600">Published {initial.publishedAt}. Editing again needs a new review; publishing then edits the same message.</p>}
            {can.submit && (status === "draft" || status === "changes_requested") && (
              <div>
                <Button
                  disabled={pending || !validation.ok || saveState !== "saved"}
                  onClick={() => {
                    flush();
                    run(submitDescription, { event_id: eventId }, () => setStatus("submitted"), "Submitted – Comms reviews it next. You'll see their answer here.");
                  }}
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Submit for Comms review
                </Button>
                {!validation.ok && <OpenErrors errors={openErrors} onPick={pickError} />}
              </div>
            )}
            {status === "submitted" && !can.review && <p className="text-gray-600">Waiting for the Comms team.</p>}
            {reviewing && <p className="text-gray-600">Approve or request changes in the bar at the top.</p>}
            {can.submit && !budgetOk && status !== "published" && (
              <p className="text-gray-600" data-testid="handoff-budget">
                It is posted once Comms and Finance have approved – Finance approves the{" "}
                <button type="button" className="text-esn underline" onClick={() => goTo("pricing")}>
                  pricing
                </button>
                {budgetStatus ? ` (now: ${BUDGET_STATUS[budgetStatus].label.toLowerCase()})` : " – set it in the Pricing stage"}.
              </p>
            )}
            {reviewing && !validation.ok && <OpenErrors errors={openErrors} onPick={pickError} />}
            {/* Approved = published: the job posts it (with @all), or edits the message already there (round 2026-11-03). */}
            {status === "approved" && (
              <p className="text-gray-600" data-testid="chat-publishing">
                {!budgetOk
                  ? "Approved by Comms – it goes to the Chat space (@all) once Finance approves the pricing."
                  : !can.hasSpace
                    ? "Approved – it goes to the Chat space (@all) as soon as the event has one."
                    : initial.publishedAt
                      ? "Approved – the Chat space message is being updated."
                      : "Approved – it is being published to the Chat space (@all)."}
              </p>
            )}
            {error && !reviewing && <Alert tone="error">{error}</Alert>}
            {reviews.length > 0 && (
              <ul className="border-t border-gray-100 pt-2 space-y-2" data-testid="reviews">
                {reviews.map((r) => (
                  <li key={r.id}>
                    <Badge tone={r.decision === "approved" ? "green" : "amber"}>{r.decision === "approved" ? "Approved" : "Changes requested"}</Badge>{" "}
                    <span className="text-xs text-gray-500">
                      {r.reviewer} · {r.when}
                    </span>
                    {r.comment && <p className="text-gray-700 whitespace-pre-line mt-0.5">{r.comment}</p>}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
  );

  if (showTemplates) {
    return (
      <div id="description" className="mx-auto max-w-3xl scroll-mt-4 space-y-4" data-testid="template-start">
        {/* Two ways to start (product redesign 2026-12-20): from a previous event's description, or from scratch. */}
        <div className="text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-esn/[0.07] text-esn" aria-hidden="true">
            <FileText className="h-6 w-6" />
          </span>
          <h2 className="text-xl font-bold tracking-tight text-gray-900">How do you want to start?</h2>
          <p className="mx-auto mt-1 max-w-xl text-sm text-gray-500">Start from the description of a previous event and change what is different this time – or write it from scratch. You choose once; the editor follows.</p>
        </div>
        {series?.text && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-esn/20 bg-esn/[0.04] p-4 text-sm shadow-card" data-testid="series-text-start">
            <Sparkles className="h-5 w-5 shrink-0 text-esn" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <strong>{series.name}</strong> has a text ready for new runs. You only fill in what is new this time.
            </span>
            <Button size="sm" onClick={() => applyTemplate(series.text, series.name)}>
              Use the {series.name} text
            </Button>
          </div>
        )}
        {!series?.text && lastRun && templates[lastRun.eventId] && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-esn/20 bg-esn/[0.04] p-4 text-sm shadow-card" data-testid="last-run">
            <Sparkles className="h-5 w-5 shrink-0 text-esn" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              This is a run of <strong>{lastRun.format}</strong> – start from its last description{lastRun.date ? ` (${lastRun.date})` : ""}?
            </span>
            <Button size="sm" onClick={() => applyTemplate(templates[lastRun.eventId], `the last ${lastRun.format}`)}>
              Use the last {lastRun.format}
            </Button>
          </div>
        )}
        <Card>
          <CardHeader>
            <div className="mr-auto">
              <CardTitle>Start from a previous event</CardTitle>
              <p className="text-sm text-gray-500">Its text is copied in; date, place and price come from this event.</p>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
              <Input aria-label="Search previous events" className="pl-9" placeholder="Search by name, venue or text (e.g. hike, pub quiz)" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            {!results.rows.length && <p className="py-4 text-center text-sm text-gray-500">{pool.length ? "No match." : "No published descriptions yet."}</p>}
            <ul className="-mx-2 text-sm" data-testid="template-results">
              {results.rows.map((r) => (
                <li key={r.rec.eventId} className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-gray-50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-gray-900">{r.rec.published.title || r.rec.eventTitle}</span>
                    <span className="flex items-center gap-2 text-xs text-gray-500">
                      {r.rec.published.dateIso}
                      {r.earlier.length > 0 && (
                        <button type="button" className="font-medium text-esn hover:underline" onClick={() => setExpand(r.key)}>
                          +{r.earlier.length} earlier
                        </button>
                      )}
                    </span>
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => applyTemplate(templates[r.rec.eventId], r.rec.published.title || r.rec.eventTitle)}>
                    Use
                  </Button>
                </li>
              ))}
            </ul>
            {results.totalGroups > results.shownGroups && <p className="text-xs text-gray-500">Showing {results.shownGroups} of {results.totalGroups} – refine the search.</p>}
          </CardContent>
        </Card>
        <button
          type="button"
          onClick={startEmpty}
          className="group flex w-full items-center gap-4 rounded-2xl border border-dashed border-gray-300 bg-white/60 p-5 text-left transition-colors hover:border-esn/40 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          data-testid="template-skip"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-600 group-hover:bg-esn/[0.07] group-hover:text-esn" aria-hidden="true">
            <PencilLine className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-gray-900">Start with an empty description</span>
            <span className="block text-sm text-gray-500">The template with the event&apos;s date, place and price filled in.</span>
          </span>
          <ArrowRight className="h-5 w-5 shrink-0 text-gray-400 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  // The post's state, saving, its length and the event's category (round 2026-12-20 with the preview; 2026-12-21
  // under the stages in the rail on wide screens, above the form otherwise).
  const meta = (
    <div className="grid gap-x-6 gap-y-4 rounded-2xl border border-gray-200 bg-white px-4 py-4 shadow-card sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-1" data-testid="description-meta">
      {/* The post: its state, whether it is saved and how long it is. */}
      <div className="space-y-2.5">
        <div>
          <Badge tone={st.tone} className="max-w-full whitespace-normal" data-testid="description-status">
            {st.label}
          </Badge>
          <p className={cn("mt-1.5 flex items-center gap-1 text-xs", saveState === "error" ? "text-red-700" : saveState === "saved" ? "text-emerald-700" : "text-gray-500")}>
            {saveState === "saving" ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
            ) : saveState === "saved" ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : saveState === "error" ? (
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <PencilLine className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span data-testid="save-state" aria-live="polite">
              {saveState === "new" ? "Prefilled from the event – saves as you type" : saveState === "saved" ? "Saved" : saveState === "saving" ? "Saving…" : saveState === "error" ? "Not saved" : "Unsaved changes"}
            </span>
          </p>
          {deadline && (status === "draft" || status === "changes_requested") && (
            <p className="mt-1 flex items-center gap-1 text-xs" data-testid="description-due">
              <CalendarClock className="h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden="true" />
              <DueLabel iso={deadline.iso} now={deadline.now} />
            </p>
          )}
          {others.length > 0 && (
            <p className="mt-1 flex items-center gap-1 text-xs text-esn" data-testid="presence">
              <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Also editing: {others.join(", ")}
            </p>
          )}
        </div>
        <div>
          <p className="flex items-baseline justify-between text-[11px] font-semibold uppercase tracking-wider text-gray-400">
            Length
            <span className={cn("text-xs font-semibold normal-case tracking-normal tabular-nums", tooLong ? "text-red-700" : length > CONFIG.MAX_CHARS * 0.9 ? "text-amber-800" : "text-gray-600")} title="Characters – the Chat post's limit" data-testid="char-counter">
              {formatCount(length)} / {formatCount(CONFIG.MAX_CHARS)}
            </span>
          </p>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
            <div className={cn("h-full rounded-full", tooLong ? "bg-red-500" : length > CONFIG.MAX_CHARS * 0.9 ? "bg-amber-500" : "bg-esn/60")} style={{ width: `${Math.min(100, Math.round((length / CONFIG.MAX_CHARS) * 100))}%` }} />
          </div>
        </div>
      </div>
      {sorting && (
        <div className="border-t border-gray-100 pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0 xl:border-l-0 xl:border-t xl:pl-0 xl:pt-4">
          <SortingBar eventId={eventId} sorting={sorting} onCategory={followCategory} />
          {series?.canSave && fields.intro.trim() && <SeriesTextDialog series={series} fields={fields} />}
        </div>
      )}
    </div>
  );

  return (
    <div id="description" className="grid grid-cols-1 gap-6 xl:grid-cols-[15rem_minmax(0,1fr)_minmax(0,1fr)] scroll-mt-4">
      {series?.canSave && series.ask && (status === "approved" || status === "published") && (
        <div className="empty:hidden xl:col-span-3">
          <SeriesTextQuestion eventId={eventId} series={series} fields={fields} />
        </div>
      )}
      {/* Comms' decision at the top, staying in view (usability review #17). */}
      {reviewing && (
        <div className="sticky top-0 z-20 xl:col-span-3 rounded-xl border border-esn/30 bg-white/95 p-3 shadow-md backdrop-blur space-y-2" data-testid="review-bar">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-auto text-sm font-semibold text-esn-dark">Waiting for your review</span>
            {/* Approving publishes it to the Chat space (round 2026-11-03). */}
            <Button
              variant="success"
              size="sm"
              disabled={pending || !validation.ok}
              onClick={approve}
              title={budgetOk ? "Approves the description and publishes it to the event's Chat space" : "Approves the text; it is posted once Finance approves the pricing"}
            >
              {budgetOk ? "Approve and publish" : "Approve"}
            </Button>
            <Button variant="outline" size="sm" disabled={pending || !comment.trim()} onClick={requestChanges}>
              Request changes
            </Button>
          </div>
          <Textarea aria-label="Review comment" placeholder="Comment (required when requesting changes)" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} className="min-h-0" />
          {!validation.ok && <p className="text-xs text-amber-800">Approving needs the points listed under “Comms hand-off” fixed – fix typos yourself, or request changes.</p>}
          {!budgetOk && (
            <p className="flex items-center gap-1.5 text-xs text-amber-800" data-testid="review-budget">
              <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
              {budgetStatus ? `Pricing: ${BUDGET_STATUS[budgetStatus].label}.` : "The OC has not set the pricing yet."} You can approve now – the post waits for Finance –{" "}
              <button type="button" className="font-semibold underline" onClick={() => goTo("pricing")}>
                see the pricing
              </button>
            </p>
          )}
          {error && <Alert tone="error">{error}</Alert>}
        </div>
      )}
      {/* The stages as one slim row that stays at the top while the description scrolls (2026-12-21; a stepper with a
          progress bar since the product redesign 2026-12-20): each stage with its number or tick and what is left to fix. */}
      {/* The rail (2026-12-21): the stages listed down the left with the post's state under them, staying in view.
          Narrower, it dissolves into the page: the stages a row at the top, the state above the form. */}
      <aside
        aria-label="Stages and state of the description"
        className={cn("contents xl:block xl:space-y-4 xl:self-start xl:sticky", reviewing ? "xl:top-44" : "xl:top-4", showRequest && lastRequest && "xl:row-span-2")}
      >
      <nav
        aria-label="Stages of the description"
        className={cn("rounded-2xl border border-gray-200 bg-white/95 px-2 py-1.5 shadow-card backdrop-blur sm:px-3 xl:static xl:p-2", !reviewing && "sticky top-0 z-20")}
        data-testid="stage-bar"
      >
        <p className="sr-only">
          {allOnOnePage ? "All stages" : `Step ${stageIndex + 1} of ${STAGES.length}`}, {stagesDone} of {STAGES.length} complete
        </p>
        <div className="flex items-center gap-2 xl:flex-col xl:items-stretch xl:gap-1">
        <ol className="relative flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none] sm:flex-wrap sm:overflow-visible xl:flex-col xl:flex-nowrap [&::-webkit-scrollbar]:hidden">
          {STAGES.map((s, i) => {
            const errs = s === "handoff" ? 0 : validation.errors[s].length;
            const done = s === "handoff" ? status === "approved" || status === "published" : errs === 0;
            const current = !allOnOnePage && stage === s;
            return (
              <li key={s} className="shrink-0">
                <button
                  type="button"
                  onClick={() => (allOnOnePage ? document.getElementById(`step-${s}`)?.scrollIntoView({ behavior: "smooth", block: "start" }) : goTo(s))}
                  aria-current={current ? "step" : undefined}
                  className={cn(
                    "flex items-center gap-2 whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:w-full",
                    current ? "bg-esn/[0.07] text-esn" : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                  )}
                  data-testid={`stage-${s}`}
                >
                  <span
                    className={cn(
                      "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                      current ? "bg-esn text-white" : done ? "bg-emerald-500 text-white" : errs ? "bg-warning-soft text-amber-800 ring-1 ring-amber-300" : "bg-gray-100 text-gray-500"
                    )}
                    aria-hidden="true"
                  >
                    {done && !current ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
                  </span>
                  {STAGE_TITLES[s]}
                  {errs > 0 && (
                    <span className="rounded-full bg-warning-soft px-1.5 text-[11px] font-semibold text-amber-800 xl:ml-auto">
                      {errs}
                      <span className="sr-only"> to fix</span>
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
          <button
            type="button"
            onClick={() => setAllOnOnePage((v) => !v)}
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "shrink-0 text-gray-600 xl:mt-1 xl:justify-start xl:border-t xl:border-gray-100 xl:pt-2")}
            title={allOnOnePage ? "One stage at a time" : "All on one page"}
            data-testid="stage-all"
          >
            <LayoutList className="h-4 w-4" aria-hidden="true" />
            <span className="hidden lg:inline">{allOnOnePage ? "One stage at a time" : "All on one page"}</span>
          </button>
        </div>
      </nav>
      {meta}
      {/* Tips for the text beside it, not inside the preview (2026-12-21): the preview shows only the post. */}
      {validation.warnings.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-warning-soft px-4 py-3" data-testid="suggestions">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-800">
            <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
            Suggestions
          </p>
          <ul className="mt-1.5 space-y-1.5 text-sm text-amber-900">
            {validation.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      </aside>
      {/* Comms' request in full, as its own notice (the stage bar cut it to one line). */}
      {showRequest && lastRequest && (
        <div
          className={cn(
            "flex flex-wrap items-start gap-x-3 gap-y-2 rounded-2xl border px-5 py-4 xl:col-span-2 sm:px-6",
            status === "changes_requested" ? "border-amber-200 bg-warning-soft" : "border-esn/15 bg-esn/[0.04]"
          )}
          data-testid="last-request"
        >
          <MessageSquareWarning className={cn("mt-0.5 h-5 w-5 shrink-0", status === "changes_requested" ? "text-amber-700" : "text-esn")} aria-hidden="true" />
          <div className="min-w-[14rem] flex-1">
            <p className={cn("text-sm font-semibold", status === "changes_requested" ? "text-amber-900" : "text-esn-dark")}>Comms asked for changes</p>
            {lastRequest.comment && <p className="mt-0.5 line-clamp-3 whitespace-pre-line text-sm text-gray-700">{lastRequest.comment}</p>}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="ml-8 sm:ml-0"
            onClick={() => (allOnOnePage ? document.getElementById("step-handoff")?.scrollIntoView({ behavior: "smooth", block: "start" }) : goTo("handoff"))}
          >
            See the details
          </Button>
        </div>
      )}
      <div className="space-y-4">
        {saveError && <Alert tone="error">{saveError}</Alert>}


        {TEXT_STEPS.filter(shows).map((step) => (
          <Card key={step} id={`step-${step}`} className={cn("scroll-mt-40", changed.has(step) && "ring-2 ring-esn/40")}>
            <CardHeader>
              <StepNumber n={STAGES.indexOf(step) + 1} />
              <CardTitle>{STEP_TITLES[step]}</CardTitle>
              {changed.has(step) && <Badge tone="blue">Changed since the review</Badge>}
              {validation.errors[step].length > 0 && <Badge tone="amber">{validation.errors[step].length} to fix</Badge>}
            </CardHeader>
            <CardContent className="space-y-3">
              {step === "basics" && (
                <>
                  {text("title", "Event name")}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Date" htmlFor="f-dateIso">
                      <Input id="f-dateIso" type="date" value={fields.dateIso} onChange={(e) => change("dateIso", e.target.value)} onBlur={flush} />
                    </Field>
                    {text("time", "Time", { hint: "19:30, 7pm, 19:30–22:00 or TBA" })}
                  </div>
                  {eventDate && (
                    <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900" role="status" data-testid="date-mismatch">
                      The event is on <strong>{formatDateTime(startsAt)}</strong> – the post says something else.{" "}
                      <button
                        type="button"
                        className="font-semibold underline"
                        onClick={() => {
                          change("dateIso", eventDate.dateIso);
                          change("time", eventDate.time);
                        }}
                      >
                        Use the event&apos;s date in the post
                      </button>
                      {(status === "submitted" || status === "approved" || status === "published") && " (it then needs Comms' review again)"}
                    </div>
                  )}
                  <Field
                    label="How many participants?"
                    htmlFor="f-capacity"
                    hint={capacityError ?? "The most who can join. Used for the room request and the pricing – and saved on the event."}
                  >
                    <Input
                      id="f-capacity"
                      className="max-w-32"
                      inputMode="numeric"
                      placeholder="30"
                      value={capacity}
                      disabled={!place.canSaveEvent}
                      onChange={(e) => setCapacity(e.target.value)}
                      onBlur={saveCapacity}
                      data-testid="participants"
                    />
                  </Field>
                  <fieldset className="space-y-2" data-testid="where">
                    <legend className="mb-1 text-sm font-medium text-gray-700">Where</legend>
                    {rooms && (
                      <div className="inline-flex flex-wrap gap-0.5 rounded-lg bg-gray-200/70 p-1 text-sm" role="radiogroup" aria-label="Where">
                        {[
                          { on: !universityRoom, label: "At a venue", pick: () => setUniversityRoom(false), disabled: roomLocked },
                          { on: universityRoom, label: "In a university room (HR books it)", pick: () => setUniversityRoom(true), disabled: false },
                        ].map((o) => (
                          <button
                            key={o.label}
                            type="button"
                            role="radio"
                            aria-checked={o.on}
                            disabled={o.disabled && !o.on}
                            onClick={o.pick}
                            title={o.disabled && !o.on ? "A room is requested or booked – withdraw it first" : undefined}
                            className={cn("rounded-md px-3 py-1.5 font-medium transition-colors disabled:opacity-50", o.on ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900")}
                            data-testid={o.on ? "where-current" : undefined}
                          >
                            {o.label}
                          </button>
                        ))}
                      </div>
                    )}
                    {rooms && universityRoom && (
                      <div className="space-y-2 rounded-xl border border-gray-200 p-3" data-testid="university-room">
                        <RoomRequests eventId={eventId} rooms={rooms.list} canRequest={rooms.canRequest} defaultStart={rooms.defaultStart} defaultEnd={rooms.defaultEnd} defaultPeople={capacityN ?? rooms.defaultPeople} />
                        <p className="text-xs text-gray-500">When HR has booked it, the room and its address are filled in by themselves.</p>
                      </div>
                    )}
                    {/* A university room needs no address form: HR's booking fills in room and address. */}
                    {rooms && universityRoom ? (
                      text("venue", roomBooked ? "Venue line in the post" : "Venue line in the post until the room is booked", {
                        placeholder: "LMU Main Building (room follows)",
                        hint: roomBooked ? "Filled in from HR's booking – reword it if you like." : undefined,
                      })
                    ) : (
                      <VenueFields
                        eventId={eventId}
                        initial={place}
                        canSaveEvent={place.canSaveEvent}
                        postVenue={fields.venue}
                        onVenue={(v) => change("venue", v)}
                        post={{ meeting: fields.meeting, meetingTime: fields.meetingTime }}
                        onMeeting={(m, t) => {
                          change("meeting", m);
                          change("meetingTime", t);
                        }}
                      />
                    )}
                  </fieldset>
                </>
              )}
              {step === "intro" && (
                <>
                  {text("hook", "Hook: “Are you ready for …?”", { placeholder: "a night at the museum" })}
                  {text("intro", "Introduction (2–4 sentences)", { area: true })}
                </>
              )}
              {step === "program" && (
                <>
                  {text("program", "What does the event look like? (one point per line)", { area: true })}
                  {text("bring", "What should I bring? (one item per line, end with an emoji)", { area: true, placeholder: "Good mood 😄" })}
                  <LinksField value={fields.links} onChange={(v) => change("links", v)} onBlur={flush} />
                </>
              )}
              {step === "extras" && (
                <>
                  {text("importantHeading", "Important info heading (optional)", { placeholder: CONFIG.DEFAULT_IMPORTANT_HEADING })}
                  {text("important", "Important info (one point per line, optional)", { area: true, rows: 3 })}
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={fields.weather} onChange={(e) => change("weather", e.target.checked)} /> Add the weather note (outdoor events)
                  </label>
                  {text("closing", "Closing: “We can’t wait to …”", { placeholder: "see you there!" })}
                  <div className="border-t border-gray-100 pt-3">
                    <Field
                      label="Risk notice (optional, e.g. for hikes and sports)"
                      htmlFor="f-riskNotice"
                      hint={
                        riskLocked
                          ? "People have signed in and agreed to this text – it can no longer change."
                          : "Not in the post: participants read it and agree to it when they sign in at the event. Fixed once the first person signed in."
                      }
                    >
                      <Textarea
                        id="f-riskNotice"
                        rows={3}
                        maxLength={CONFIG.MAX_RISK_NOTICE}
                        value={fields.riskNotice}
                        disabled={riskLocked}
                        placeholder="Mountain hike, 4 hours, steep paths. Bring hiking boots."
                        onChange={(e) => change("riskNotice", e.target.value)}
                        onBlur={flush}
                      />
                    </Field>
                  </div>
                </>
              )}
              {validation.errors[step].length > 0 && (
                <ul className="space-y-1 rounded-xl border border-red-100 bg-red-50/60 px-4 py-3 text-sm text-red-700">
                  {validation.errors[step].map((e) => (
                    <li key={e} className="flex gap-2">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      {e}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ))}
        {!allOnOnePage && stage === "esn" && esnCard}
        {!allOnOnePage && stage === "pricing" && pricingCard}
        {!allOnOnePage && stage === "handoff" && handoffCard}
        {!allOnOnePage && (
          // Only "Next" (round 2026-12-20): the stage bar already shows where you are and goes back.
          stageIndex < STAGES.length - 1 && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white px-5 py-3 shadow-card sm:px-6" data-testid="stage-nav">
              <span className="text-sm text-gray-500">Saved as you type</span>
              <Button onClick={() => goTo(STAGES[stageIndex + 1])} data-testid="stage-next">
                Next: {STAGE_TITLES[STAGES[stageIndex + 1]]} <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          )
        )}
      </div>

      {/* The preview stays in view while editing (usability review #16): under the stage bar, as tall as the
          screen allows – one stage at a time it fills the column and the post scrolls inside it (2026-12-21). Its
          height leaves room for the footer, so it can settle at the top even when the page is short. */}
      <div
        className={cn(
          "space-y-4 xl:sticky",
          reviewing ? "h-fit xl:top-44 xl:max-h-[calc(100dvh-12rem)] xl:overflow-y-auto xl:pr-1" : "xl:top-4",
          !reviewing && (allOnOnePage ? "h-fit xl:max-h-[calc(100dvh-6rem)] xl:overflow-y-auto xl:pr-1" : "xl:flex xl:h-[calc(100dvh-6rem)] xl:flex-col")
        )}
        data-testid="preview-column"
      >
        <Card className={cn(!reviewing && !allOnOnePage && "xl:flex xl:min-h-0 xl:flex-1 xl:flex-col")}>
          <CardContent className={cn("pt-4 sm:pt-5", !reviewing && !allOnOnePage && "xl:min-h-0 xl:flex-1 xl:overflow-y-auto")} data-testid="preview-scroll" tabIndex={!reviewing && !allOnOnePage ? 0 : undefined} role="region" aria-label="Preview of the post">
            {/* The post as it will appear (2026-12-21: without the sender's avatar beside it, so the text gets the width). */}
            <p className="mb-1.5 text-xs font-semibold text-gray-700" aria-hidden="true">
              ESN MESA <span className="font-normal text-gray-400">· preview of the post in the event&apos;s Chat space</span>
            </p>
            <div className="rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3.5 text-sm leading-relaxed break-words text-gray-800 [&_a]:text-esn [&_a]:underline" data-testid="preview" dangerouslySetInnerHTML={{ __html: rendered.html }} />
            {/* Comms copies what is approved; before that the text may still change. */}
            {can.review && (status === "approved" || status === "published") && <CopyFor fields={fields} />}
            {fields.riskNotice.trim() && (
              <div className="mt-3">
                <p className="mb-1.5 text-xs font-semibold text-gray-700" aria-hidden="true">
                  Attendance form <span className="font-normal text-gray-400">· shown when participants sign in</span>
                </p>
                <RiskNotice text={fields.riskNotice} />
              </div>
            )}
          </CardContent>
        </Card>

        {allOnOnePage && esnCard}
        {allOnOnePage && pricingCard}
        {allOnOnePage && handoffCard}
      </div>
    </div>
  );
}

/** The open errors next to the submit or approve button, each a link to its step (usability review #16). */
function OpenErrors({ errors, onPick }: { errors: Array<{ step: StepId; e: string }>; onPick: (s: StepId) => void }) {
  return (
    <div className="mt-2 text-xs" data-testid="open-errors">
      <p className="text-gray-600">Fix these first:</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-4">
        {errors.map(({ step, e }) => (
          <li key={`${step}-${e}`}>
            <a
              href={`#step-${step}`}
              className="text-red-700 hover:underline"
              onClick={(ev) => {
                ev.preventDefault();
                onPick(step);
              }}
            >
              {STEP_TITLES[step]}: {e}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
