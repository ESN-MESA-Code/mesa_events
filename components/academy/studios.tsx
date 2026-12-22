"use client";

// MESA Academy's practice studios: forms that run MESA's own code – the
// description template and its checks (lib/description/template.ts), the
// reimbursement rules in force (lib/reimbursement.ts), Sugar's visibility
// texts (lib/sugar/ui.ts) – and save nothing. The idea and sugar coaches add
// Academy tips, marked as such.
import { useMemo, useState } from "react";
import Link from "next/link";
import { CircleAlert, CircleCheck, FlaskConical, Info, Lightbulb, RotateCcw, Sparkles, TriangleAlert } from "lucide-react";
import { CONFIG, emptyFields, renderDescription, validateStep, type DescriptionFields } from "@/lib/description/template";
import { EXPENSE_KIND_LABELS, FLAG_LABELS, findRule, kindsFor, ruleText, suggestAmount, type ExpenseKind, type Rule } from "@/lib/reimbursement";
import { EVENT_TYPE_LABELS } from "@/lib/labels";
import { composeHelpText, MESSAGE_MAX } from "@/lib/sugar/ui";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { cn } from "@/lib/utils";

function StudioFrame({ title, intro, children, testId }: { title: string; intro: React.ReactNode; children: React.ReactNode; testId: string }) {
  return (
    <section className="rounded-2xl border-2 border-dashed border-emerald-300 bg-white p-4 sm:p-5" aria-label={title} data-testid={testId}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-1 text-xs font-semibold text-emerald-800">
          <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
          Practice studio · nothing is saved or sent
        </span>
      </div>
      <h3 className="mt-3 text-base font-bold text-gray-900">{title}</h3>
      <div className="mt-1 text-sm text-gray-600">{intro}</div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Messages({ errors, warnings, okText }: { errors: string[]; warnings: string[]; okText: string }) {
  return (
    <div aria-live="polite" className="space-y-2">
      {errors.map((e) => (
        <p key={e} className="flex gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <span className="sr-only">Error: </span>
            {e}
          </span>
        </p>
      ))}
      {warnings.map((w) => (
        <p key={w} className="flex gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-[#7A3E05]">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <span className="sr-only">Warning: </span>
            {w}
          </span>
        </p>
      ))}
      {!errors.length && !warnings.length && (
        <p className="flex gap-2 rounded-lg bg-success-soft px-3 py-2 text-sm font-medium text-emerald-900">
          <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {okText}
        </p>
      )}
    </div>
  );
}

// ─── Description ────────────────────────────────────────────────────────────

const WEAK_DESCRIPTION: Partial<DescriptionFields> = {
  title: "bowling",
  time: "evening",
  venue: "",
  price: "",
  hook: "Hello everyone!!! We are very happy to announce that this month there will be another one of our amazing events that you should definitely not miss",
  intro: "Bowling.",
  program: "Bowling\nfood\ndrinks\nmore bowling\nmusic\nphotos\ngoing home",
  bring: "money\nshoes",
  closing: "",
};

const STRONG_DESCRIPTION: Partial<DescriptionFields> = {
  title: "Bowling Night at Isar Bowling",
  time: "19:00",
  venue: "Isar Bowling, Ludwigstraße 1, 80333 München",
  price: "9.50",
  priceNote: "two games and shoes included",
  hook: "Are you ready to strike?",
  intro: "Join us for a relaxed evening of bowling with internationals from all over Munich! Never bowled before? No problem – we mix the teams so everyone has fun. Afterwards we stay for a drink at the bar.",
  program: "We meet at the entrance and form mixed teams\nTwo games of bowling\nA drink together at the bar afterwards",
  bring: "Socks 🧦\nGood mood 😄\nYour ESNcard 💳",
  closing: "We can't wait to bowl with you!",
};

/** The date in a month from now, so the example is never "in the past". */
function inAMonth(): string {
  const d = new Date(Date.now() + 30 * 86_400_000);
  return d.toISOString().slice(0, 10);
}

function fill(part: Partial<DescriptionFields>): DescriptionFields {
  return { ...emptyFields(), dateIso: inAMonth(), ...part };
}

/** The rendered post with its bold ranges. */
function PostPreview({ fields }: { fields: DescriptionFields }) {
  const r = useMemo(() => renderDescription(fields), [fields]);
  const parts: React.ReactNode[] = [];
  let at = 0;
  for (const [s, e] of r.bold) {
    if (s > at) parts.push(r.plain.slice(at, s));
    parts.push(<strong key={s}>{r.plain.slice(s, e)}</strong>);
    at = e;
  }
  parts.push(r.plain.slice(at));
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">Preview – as the post appears in the event’s Chat space</p>
      <div tabIndex={0} role="region" aria-label="Preview of the post" className="max-h-[28rem] overflow-auto whitespace-pre-wrap focus-visible:outline-2 focus-visible:outline-ring rounded-xl border border-gray-200 bg-gray-50 p-3.5 text-[13.5px] leading-relaxed text-gray-900" data-testid="description-preview">
        {parts}
      </div>
      <p className={cn("mt-1.5 text-xs tabular-nums", r.chat.length > CONFIG.MAX_CHARS ? "font-semibold text-red-700" : "text-gray-500")}>
        {r.chat.length.toLocaleString("en")} / {CONFIG.MAX_CHARS.toLocaleString("en")} characters
      </p>
    </div>
  );
}

export function DescriptionStudio() {
  const [d, setD] = useState<DescriptionFields>(() => fill(WEAK_DESCRIPTION));
  const set = (k: keyof DescriptionFields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setD((x) => ({ ...x, [k]: e.target.value }));
  const today = new Date().toISOString().slice(0, 10);
  const steps = (["basics", "pricing", "intro", "program", "extras"] as const).map((s) => validateStep(d, s, today));
  const errors = [...new Set(steps.flatMap((s) => s.errors))];
  const warnings = [...new Set(steps.flatMap((s) => s.warnings))];
  return (
    <StudioFrame
      testId="studio-description"
      title="Description studio: improve a weak draft"
      intro={
        <>
          This draft is what a rushed OC might write. Fix it until MESA’s own checks are happy – the same checks as on an event’s Description tab. Messages in red would block <em>Submit for Comms review</em>; amber ones are advice.
        </>
      }
    >
      <div className="mb-4 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => setD(fill(WEAK_DESCRIPTION))}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Weak draft
        </Button>
        <Button size="sm" variant="outline" onClick={() => setD(fill(STRONG_DESCRIPTION))}>
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Show a strong example
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setD(fill({}))}>
          Empty
        </Button>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="grid gap-3">
          <Field label="Event name" htmlFor="ds-title">
            <Input id="ds-title" value={d.title} onChange={set("title")} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Time" htmlFor="ds-time" hint="24-hour clock, e.g. 19:00 – or TBA">
              <Input id="ds-time" value={d.time} onChange={set("time")} />
            </Field>
            <Field label="Price" htmlFor="ds-price" hint="e.g. 9.50, free or TBA (in MESA it comes from the pricing)">
              <Input id="ds-price" value={d.price} onChange={set("price")} />
            </Field>
          </div>
          <Field label="Venue" htmlFor="ds-venue" hint="Name and address – people need to find it">
            <Input id="ds-venue" value={d.venue} onChange={set("venue")} />
          </Field>
          <Field label="Hook: “Are you ready for …?”" htmlFor="ds-hook">
            <Input id="ds-hook" value={d.hook} onChange={set("hook")} />
          </Field>
          <Field label="Introduction (2–4 sentences)" htmlFor="ds-intro">
            <Textarea id="ds-intro" rows={4} value={d.intro} onChange={set("intro")} />
          </Field>
          <Field label="What does the event look like? (one point per line)" htmlFor="ds-program">
            <Textarea id="ds-program" rows={4} value={d.program} onChange={set("program")} />
          </Field>
          <Field label="What should I bring? (one item per line, end with an emoji)" htmlFor="ds-bring">
            <Textarea id="ds-bring" rows={3} value={d.bring} onChange={set("bring")} />
          </Field>
          <Field label="Closing: “We can’t wait to …”" htmlFor="ds-closing">
            <Input id="ds-closing" value={d.closing} onChange={set("closing")} />
          </Field>
        </div>
        <div className="space-y-4">
          <Messages errors={errors} warnings={warnings} okText="All of MESA's checks pass – Comms would get a clean description." />
          <PostPreview fields={d} />
        </div>
      </div>
      <details className="mt-5 rounded-xl bg-gray-50 p-4 text-sm text-gray-700">
        <summary className="cursor-pointer font-semibold text-gray-900">What makes a good description?</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <strong>Facts first</strong>: a name that says what it is, the exact time, a venue with its address, the price.
          </li>
          <li>
            <strong>A short hook</strong> – one line, a question works well.
          </li>
          <li>
            <strong>2–4 sentences</strong> on what it is and why it’s fun – especially for someone new in town.
          </li>
          <li>
            <strong>The programme as a few bullet points</strong> (at most {CONFIG.MAX_BULLETS}): what happens, in order. Not “more bowling”.
          </li>
          <li>
            <strong>What to bring</strong>, each item with an emoji – and nothing people can’t know (“money” → say how much).
          </li>
          <li>
            Avoid: all caps and “!!!”, inside jokes, abbreviations newcomers don’t know, a wall of text.
          </li>
        </ul>
      </details>
    </StudioFrame>
  );
}

// ─── Receipt ────────────────────────────────────────────────────────────────

type TripType = "standard" | "special" | "day_trip" | "weekend_trip";

const euro = (cents: number) => `€${(cents / 100).toFixed(2)}`;

export function ReceiptStudio({ rules, source }: { rules: Rule[]; source: string }) {
  const [type, setType] = useState<TripType>("standard");
  const kinds = kindsFor(rules, type);
  const [kind, setKind] = useState<ExpenseKind>("ticket");
  const [role, setRole] = useState<"oc" | "helper">("helper");
  const [amount, setAmount] = useState("14.50");
  const [days, setDays] = useState("1");
  const [pre, setPre] = useState(false);
  const [budget, setBudget] = useState("");
  const k = kinds.includes(kind) ? kind : kinds[0];
  const rule = k ? findRule(rules, type, k) : null;
  const cents = Math.round(Number(amount.replace(",", ".")) * 100);
  const valid = Number.isFinite(cents) && cents > 0;
  const budgetCents = budget.trim() ? Math.round(Number(budget.replace(",", ".")) * 100) : null;
  const s = rule && valid ? suggestAmount({ rule, role, amountCents: cents, days: Number(days) || 1, preapproved: pre, budgetRemainingCents: budgetCents }) : null;
  const preset = (t: TripType, kd: ExpenseKind, r: "oc" | "helper", a: string, dd = "1", p = false) => {
    setType(t);
    setKind(kd);
    setRole(r);
    setAmount(a);
    setDays(dd);
    setPre(p);
  };
  return (
    <StudioFrame
      testId="studio-receipt"
      title="Receipt studio: what does MESA pay back?"
      intro={
        <>
          Uses the reimbursement rules {source}. Same calculation as the suggested reimbursement on an event’s Hand-in tab; Finance confirms or adjusts the amount.
        </>
      }
    >
      <div className="mb-4 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => preset("standard", "ticket", "helper", "14.50")}>
          Helper: €14.50 bouldering ticket
        </Button>
        <Button size="sm" variant="outline" onClick={() => preset("day_trip", "food_allowance", "helper", "11.00")}>
          Helper: €11 lunch on a day trip
        </Button>
        <Button size="sm" variant="outline" onClick={() => preset("weekend_trip", "further_expenses", "helper", "18.00")}>
          Museum on a weekend trip
        </Button>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="grid content-start gap-3 sm:grid-cols-2">
          <Field label="Event type" htmlFor="rs-type">
            <Select id="rs-type" value={type} onChange={(e) => setType(e.target.value as TripType)}>
              {(Object.keys(EVENT_TYPE_LABELS) as TripType[]).map((t) => (
                <option key={t} value={t}>
                  {EVENT_TYPE_LABELS[t]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="You were" htmlFor="rs-role">
            <Select id="rs-role" value={role} onChange={(e) => setRole(e.target.value as "oc" | "helper")}>
              <option value="oc">OC</option>
              <option value="helper">Helper</option>
            </Select>
          </Field>
          <Field label="What for" htmlFor="rs-kind">
            <Select id="rs-kind" value={k} onChange={(e) => setKind(e.target.value as ExpenseKind)}>
              {kinds.map((x) => (
                <option key={x} value={x}>
                  {EXPENSE_KIND_LABELS[x]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Amount paid (€)" htmlFor="rs-amount">
            <Input id="rs-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          {rule?.per_day && (
            <Field label="Days" htmlFor="rs-days">
              <Input id="rs-days" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />
            </Field>
          )}
          {rule?.requires_preapproval && (
            <label className="flex items-center gap-2 self-end pb-2 text-sm text-gray-800 sm:col-span-2">
              <input type="checkbox" checked={pre} onChange={(e) => setPre(e.target.checked)} className="h-4 w-4 accent-esn" />
              In the approved budget, or Finance pre-approved it before I bought it
            </label>
          )}
          {rule?.within_trip_budget && (
            <Field label="Left of the approved budget's line (€), if it has one" htmlFor="rs-budget">
              <Input id="rs-budget" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="not set" />
            </Field>
          )}
        </div>
        <div aria-live="polite" className="space-y-3" data-testid="receipt-result">
          {!rule ? (
            <p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-700">Not reimbursed for this event type.</p>
          ) : !valid ? (
            <p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-700">Enter the amount you paid, e.g. 12.50.</p>
          ) : (
            s && (
              <div className="rounded-xl bg-esn/[0.05] p-4">
                <p className="text-sm text-gray-600">Suggested reimbursement</p>
                <p className="text-3xl font-bold tabular-nums text-esn">{euro(s.suggestedCents)}</p>
                <p className="mt-1 text-sm text-gray-700">
                  Rule: {ruleText(rule, role)}
                  {rule.condition_note ? ` · ${rule.condition_note}` : ""}
                </p>
                {s.flags.map((f) => (
                  <p key={f} className="mt-2 flex gap-1.5 text-sm text-[#7A3E05]">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    {FLAG_LABELS[f]}
                  </p>
                ))}
              </div>
            )
          )}
          <div className="rounded-xl border border-gray-200 p-4 text-sm text-gray-700">
            <p className="font-semibold text-gray-900">Then, in MESA:</p>
            <ol className="mt-1.5 list-decimal space-y-1 pl-5">
              <li>Register the receipt on the event’s Hand-in tab.</li>
              <li>Hand the paper receipt (Beleg) to Finance – no photos.</li>
              <li>Follow it on Expenses: Paper receipt received → Checked → Paid.</li>
            </ol>
          </div>
        </div>
      </div>
    </StudioFrame>
  );
}

// ─── Idea pitch ─────────────────────────────────────────────────────────────

const WEAK_PITCH = { title: "Party", pitch: "Would be fun!", ocs: "1", helpers: "8" };
const STRONG_PITCH = {
  title: "Winter Hike to the Herzogstand",
  pitch:
    "An easy half-day hike with a view over the lakes, reachable by regional train from Munich. Perfect for internationals who haven't seen the Alps in winter yet – and a great way to get to know each other. Costs: the Bayern-Ticket split in groups (about €12 per person), snacks brought along.",
  ocs: "1",
  helpers: "2",
};

export function IdeaStudio() {
  const [v, setV] = useState(WEAK_PITCH);
  const [why, setWhy] = useState(false);
  const words = v.title.trim().split(/\s+/).filter(Boolean);
  const sentences = v.pitch.split(/[.!?]+\s/).filter((s) => s.trim().length > 3).length;
  const tips = [
    { ok: words.length >= 2 && !/^(event|party|trip|night)$/i.test(v.title.trim()), text: "The title says what it is and where – “Winter Hike to the Herzogstand”, not “Party”." },
    { ok: v.pitch.trim().length >= 120 && sentences >= 2, text: "The pitch says what happens in two or three sentences." },
    { ok: why, text: "It says why internationals would love it (tick it yourself – only you can judge)." },
    { ok: /€|eur|euro|free|kostenlos|\d+\s?(€|eur)/i.test(v.pitch), text: "It gives rough costs – for participants and for MESA." },
    { ok: Number(v.ocs) >= 1 && Number(v.helpers) <= 4, text: "The team size is realistic – most events need 1 OC and 1–3 helpers." },
  ];
  const score = tips.filter((t) => t.ok).length;
  return (
    <StudioFrame
      testId="studio-idea"
      title="Idea studio: a pitch the Events team says yes to"
      intro={
        <>
          The fields are those of <Link href="/ideas" className="text-esn underline">Ideas → Propose an idea</Link>; its hint asks: “What is it, why would internationals love it, rough costs?”. The tips below are the Academy’s, not MESA’s rules.
        </>
      }
    >
      <div className="mb-4 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => (setV(WEAK_PITCH), setWhy(false))}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Weak pitch
        </Button>
        <Button size="sm" variant="outline" onClick={() => (setV(STRONG_PITCH), setWhy(true))}>
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Show a strong example
        </Button>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="grid gap-3">
          <Field label="Title" htmlFor="is-title">
            <Input id="is-title" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
          </Field>
          <Field label="Pitch" htmlFor="is-pitch" hint="What is it, why would internationals love it, rough costs?">
            <Textarea id="is-pitch" rows={5} value={v.pitch} onChange={(e) => setV({ ...v, pitch: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="OCs needed" htmlFor="is-ocs">
              <Input id="is-ocs" inputMode="numeric" value={v.ocs} onChange={(e) => setV({ ...v, ocs: e.target.value })} />
            </Field>
            <Field label="Helpers needed" htmlFor="is-helpers">
              <Input id="is-helpers" inputMode="numeric" value={v.helpers} onChange={(e) => setV({ ...v, helpers: e.target.value })} />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-800">
            <input type="checkbox" checked={why} onChange={(e) => setWhy(e.target.checked)} className="h-4 w-4 accent-esn" />
            My pitch says why internationals would love it
          </label>
        </div>
        <div aria-live="polite">
          <p className="text-sm font-semibold text-gray-900">
            Academy tips: {score} of {tips.length}
          </p>
          <ul className="mt-2 space-y-2">
            {tips.map((t) => (
              <li key={t.text} className={cn("flex gap-2 rounded-lg px-3 py-2 text-sm", t.ok ? "bg-success-soft text-emerald-900" : "bg-gray-50 text-gray-700")}>
                {t.ok ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" aria-label="Done:" /> : <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#D97A16]" aria-label="Tip:" />}
                {t.text}
              </li>
            ))}
          </ul>
          {score === tips.length && <p className="mt-3 text-sm font-medium text-emerald-800">Ready to propose for real in Ideas.</p>}
        </div>
      </div>
    </StudioFrame>
  );
}

// ─── Sugar ──────────────────────────────────────────────────────────────────

export function SugarStudio() {
  const [to, setTo] = useState("Léa");
  const [text, setText] = useState("Thanks for everything!");
  const [pub, setPub] = useState(true);
  const [anon, setAnon] = useState(false);
  const name = to.trim() || "them";
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const generic = /^(thanks?( you)?( so much)?( for everything)?|thx|great job|you('re| are) (great|the best))[.!]*$/i.test(text.trim());
  const tips = [
    { ok: words >= 12 && !generic, text: "Name what they did – “you covered my office hour on Tuesday at two hours' notice” beats “thanks for everything”." },
    { ok: /\b(because|so that|which|meant|helped|made)\b/i.test(text), text: "Say what difference it made (“… so the newcomers weren't left alone”)." },
    { ok: text.length <= MESSAGE_MAX, text: `Short enough: at most ${MESSAGE_MAX} characters.` },
  ];
  return (
    <StudioFrame testId="studio-sugar" title="Sugar studio: a thank-you that means something" intro="Draft a note before you send it in Sugar. The line under the switches is MESA's own text – it tells you exactly who will see the note.">
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="grid gap-3">
          <Field label="To" htmlFor="ss-to" hint="In MESA you pick a member or a whole team">
            <Input id="ss-to" value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
          <Field label="Your message" htmlFor="ss-text">
            <Textarea id="ss-text" rows={4} value={text} maxLength={MESSAGE_MAX + 50} onChange={(e) => setText(e.target.value)} placeholder="What did they do that made a difference?" />
          </Field>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Visibility and signature">
            <Button size="sm" variant={pub ? "default" : "outline"} aria-pressed={pub} onClick={() => setPub(true)}>
              Public on board
            </Button>
            <Button size="sm" variant={!pub ? "default" : "outline"} aria-pressed={!pub} onClick={() => setPub(false)}>
              Private to {name}
            </Button>
            <Button size="sm" variant={!anon ? "default" : "outline"} aria-pressed={!anon} onClick={() => setAnon(false)}>
              Signed
            </Button>
            <Button size="sm" variant={anon ? "default" : "outline"} aria-pressed={anon} onClick={() => setAnon(true)}>
              Anonymous
            </Button>
          </div>
          <p className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-700" aria-live="polite">
            {composeHelpText(pub, anon, name)}
          </p>
        </div>
        <div aria-live="polite">
          <p className="text-sm font-semibold text-gray-900">Academy tips</p>
          <ul className="mt-2 space-y-2">
            {tips.map((t) => (
              <li key={t.text} className={cn("flex gap-2 rounded-lg px-3 py-2 text-sm", t.ok ? "bg-success-soft text-emerald-900" : "bg-gray-50 text-gray-700")}>
                {t.ok ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" aria-label="Done:" /> : <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#D97A16]" aria-label="Tip:" />}
                {t.text}
              </li>
            ))}
          </ul>
          <Link href="/sugar/new" target="_blank" className="mt-4 inline-flex text-sm font-semibold text-esn hover:underline">
            Ready? Send it for real in Sugar (new tab) →
          </Link>
        </div>
      </div>
    </StudioFrame>
  );
}
