// What an OC plans with the board around an event (round 2026-12-19): the
// budget Finance approves and the university rooms HR books. Shapes,
// labels and loaders shared by the event page, the description editor,
// Finance and HR. RLS decides what the viewer reads.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export type BudgetStatus = "draft" | "submitted" | "approved" | "declined" | "discussing";

export interface CostLine {
  label: string;
  amount_cents: number;
  /** By when it is paid (a deposit; big events, round 2026-12-20): YYYY-MM-DD. */
  due_on?: string;
  /**
   * What the team pays itself and claims back from this line (round
   * 2026-12-21): the approved line is the trip's budget for social
   * activities, or pre-approves further expenses (attractions, museums).
   */
  covers?: CoveredKind;
}

/** Expense kinds a budget line can set money aside for (mirrors save_event_budget()). */
export const COVERED_KINDS = ["social_ancillary", "further_expenses"] as const;
export type CoveredKind = (typeof COVERED_KINDS)[number];

export const COVERS_LABEL: Record<CoveredKind, string> = {
  social_ancillary: "Team's social activities (claimed back)",
  further_expenses: "Attractions, museums (claimed back)",
};

export interface EventBudget {
  eventId: string;
  /** The normal price; 0 = free, null = not set yet. */
  priceCents: number | null;
  /** The price for ESNcard holders (null: none separate; round 2026-12-20). */
  esncardPriceCents: number | null;
  expectedParticipants: number | null;
  expectedIncomeCents: number;
  costs: CostLine[];
  reason: string;
  status: BudgetStatus;
  remarks: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  submittedAt: string | null;
}

export const BUDGET_STATUS: Record<BudgetStatus, { label: string; tone: "gray" | "blue" | "green" | "amber" | "red" }> = {
  draft: { label: "Draft – not sent to Finance", tone: "gray" },
  submitted: { label: "Waiting for Finance", tone: "blue" },
  approved: { label: "Approved by Finance", tone: "green" },
  declined: { label: "Not approved – change and send again", tone: "red" },
  discussing: { label: "Finance wants to talk", tone: "amber" },
};

export function costTotal(costs: CostLine[]): number {
  return costs.reduce((s, c) => s + (Number.isFinite(c.amount_cents) ? c.amount_cents : 0), 0);
}

/** "12.50" / "12,50" / "12" → 1250; "" → null; anything else → NaN. */
export function parseEuro(input: string): number | null {
  const s = input.trim().replace(/\s/g, "").replace(/^€/, "");
  if (!s) return null;
  if (!/^\d{1,7}([.,]\d{1,2})?$/.test(s)) return Number.NaN;
  return Math.round(Number(s.replace(",", ".")) * 100);
}

/** "free", "€ 9.50", "€ 9.50 · ESNcard € 7.50" or "not set". */
export function budgetPriceText(b: Pick<EventBudget, "priceCents" | "esncardPriceCents">, formatCents: (c: number) => string): string {
  if (b.priceCents === null) return "not set";
  if (b.priceCents === 0) return "free";
  return b.esncardPriceCents !== null ? `${formatCents(b.priceCents)} · ESNcard ${formatCents(b.esncardPriceCents)}` : formatCents(b.priceCents);
}

/** The post's prices from the pricing: { price: "9.50", esncardPrice: "7.50" } or { price: "free", esncardPrice: "" }. */
export function postPriceFields(priceCents: number, esncardPriceCents: number | null): { price: string; esncardPrice: string } {
  if (priceCents === 0) return { price: "free", esncardPrice: "" };
  return { price: (priceCents / 100).toFixed(2), esncardPrice: esncardPriceCents !== null ? (esncardPriceCents / 100).toFixed(2) : "" };
}

export const centsToInput = (c: number | null | undefined) => (c === null || c === undefined ? "" : (c / 100).toFixed(2));

type BudgetRow = Database["public"]["Tables"]["event_budgets"]["Row"];

export function toBudget(r: BudgetRow): EventBudget {
  return {
    eventId: r.event_id,
    priceCents: r.price_cents,
    esncardPriceCents: r.esncard_price_cents,
    expectedParticipants: r.expected_participants,
    expectedIncomeCents: r.expected_income_cents,
    costs: Array.isArray(r.costs)
      ? (r.costs as unknown as CostLine[]).map((c) => ({
          label: String(c.label ?? ""),
          amount_cents: Number(c.amount_cents) || 0,
          ...(typeof c.due_on === "string" && c.due_on ? { due_on: c.due_on } : {}),
          ...(c.covers && (COVERED_KINDS as readonly string[]).includes(c.covers) ? { covers: c.covers } : {}),
        }))
      : [],
    reason: r.reason,
    status: r.status as BudgetStatus,
    remarks: r.remarks,
    reviewedBy: r.reviewed_by,
    reviewedAt: r.reviewed_at,
    submittedAt: r.submitted_at,
  };
}

/**
 * How many participants pay for the costs (big events, round 2026-12-20):
 * the costs over the price most of them pay (the ESNcard price when there
 * is one); null when free or no price yet.
 */
export function breakEven(b: Pick<EventBudget, "priceCents" | "esncardPriceCents" | "costs">): number | null {
  const perHead = b.esncardPriceCents ?? b.priceCents;
  if (!perHead) return null;
  return Math.ceil(costTotal(b.costs) / perHead);
}

export async function loadBudget(supabase: SupabaseClient<Database>, eventId: string): Promise<EventBudget | null> {
  const { data } = await supabase.from("event_budgets").select("*").eq("event_id", eventId).maybeSingle();
  return data ? toBudget(data) : null;
}

// ── Rooms ──────────────────────────────────────────────────────────────────
export type RoomStatus = "requested" | "booked" | "declined" | "cancelled";
export type RoomSize = "small" | "medium" | "large" | "hall";

export const ROOM_SIZES: Array<{ id: RoomSize; label: string }> = [
  { id: "small", label: "Small (up to ~20)" },
  { id: "medium", label: "Medium (~20–50)" },
  { id: "large", label: "Large (~50–120)" },
  { id: "hall", label: "Lecture hall" },
];

export const ROOM_STATUS: Record<RoomStatus, { label: string; tone: "gray" | "blue" | "green" | "amber" | "red" }> = {
  requested: { label: "Requested – HR is on it", tone: "blue" },
  booked: { label: "Booked", tone: "green" },
  declined: { label: "No room", tone: "red" },
  cancelled: { label: "Cancelled", tone: "gray" },
};

export interface RoomRequest {
  id: string;
  eventId: string;
  startsAt: string;
  endsAt: string;
  people: number;
  size: RoomSize;
  requirements: string;
  status: RoomStatus;
  room: string;
  address: string;
  hrNote: string;
  requestedBy: string | null;
  handledBy: string | null;
}

type RoomRow = Database["public"]["Tables"]["room_requests"]["Row"];

export function toRoom(r: RoomRow): RoomRequest {
  return {
    id: r.id,
    eventId: r.event_id,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    people: r.people,
    size: r.size as RoomSize,
    requirements: r.requirements,
    status: r.status as RoomStatus,
    room: r.room,
    address: [r.address_street, `${r.address_postal_code} ${r.address_city}`.trim()].filter(Boolean).join(", "),
    hrNote: r.hr_note,
    requestedBy: r.requested_by,
    handledBy: r.handled_by,
  };
}

export async function loadRooms(supabase: SupabaseClient<Database>, eventId: string): Promise<RoomRequest[]> {
  const { data } = await supabase.from("room_requests").select("*").eq("event_id", eventId).order("starts_at");
  return (data ?? []).map(toRoom);
}
