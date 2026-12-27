// RLS matrix cases of the tables added after the foundation (planning,
// chat, descriptions, attendance, reimbursements). See rls-matrix.test.ts.
import crypto from "node:crypto";
import { USERS, admin } from "../helpers/local";
import { BOARD_READ, EXECUTIVE_BOARD, MEMBERS, NOBODY, ROLE_USER, TEAM, type Role, type World } from "./world";
import type { Match, Spec } from "./rls-matrix.test";

const uid = () => crypto.randomUUID();
const userOf = (role: Role) => (role === "anon" ? USERS.member : ROLE_USER[role]);

export async function insertRow(table: string, row: Record<string, unknown>, key = "id"): Promise<Match> {
  const { data, error } = await admin.from(table as never).insert(row as never).select().single();
  if (error) throw new Error(`${table}: ${error.message}`);
  return { [key]: (data as Record<string, string>)[key] };
}

const idea = () => insertRow("event_ideas", { title: "RLS idea", proposed_date: "2099-01-10", proposer_id: USERS.member.id });

async function response(w: World): Promise<string> {
  const { data } = await admin.from("volunteer_responses").select("id").eq("cycle_id", w.cycle.id).eq("profile_id", USERS.member.id).maybeSingle();
  if (data) return data.id;
  return (await insertRow("volunteer_responses", { cycle_id: w.cycle.id, profile_id: USERS.member.id })).id as string;
}

async function choice(w: World): Promise<Match> {
  const response_id = await response(w);
  await admin.from("volunteer_choices").upsert({ response_id, event_id: w.eventA.id, helper_rank: 1 });
  return { response_id, event_id: w.eventA.id };
}

export const SPECS_EXTRA: Spec[] = [
  {
    table: "event_ideas",
    select: [{ name: "member's idea", make: () => idea(), allowed: ["member", ...TEAM] }],
    insert: [
      {
        name: "own idea",
        payload: (_w, role) => ({ id: uid(), title: "RLS new idea", proposed_date: "2099-01-11", proposer_id: userOf(role).id }),
        allowed: MEMBERS,
        match: (p) => ({ id: p.id as string }),
      },
      {
        name: "idea in someone else's name",
        payload: () => ({ id: uid(), title: "RLS forged idea", proposed_date: "2099-01-11", proposer_id: USERS.executive.id }),
        allowed: ["executive"],
        match: (p) => ({ id: p.id as string }),
      },
    ],
    update: [
      { name: "pitch of member's open idea", make: () => idea(), patch: () => ({ pitch: "changed" }), allowed: ["member", "events"] },
      { name: "accept member's idea", make: () => idea(), patch: () => ({ status: "rejected" }), allowed: ["events"] },
    ],
    delete: [{ name: "member's open idea", make: () => idea(), allowed: ["member"] }],
  },
  {
    table: "volunteer_responses",
    select: [{ name: "member's response", make: async (w) => ({ id: await response(w) }), allowed: ["member", "events", ...BOARD_READ] }],
    insert: [{ payload: (w, role) => ({ id: uid(), cycle_id: w.draftCycle.id, profile_id: userOf(role).id }), allowed: NOBODY, match: (p) => ({ id: p.id as string }) }],
    update: [{ name: "member's response", make: async (w) => ({ id: await response(w) }), patch: () => ({ note: "x" }), allowed: NOBODY }],
    delete: [{ name: "member's response", make: async (w) => ({ id: await response(w) }), allowed: NOBODY }],
  },
  {
    table: "volunteer_choices",
    select: [{ name: "member's choice", make: (w) => choice(w), allowed: ["member", "events", ...BOARD_READ] }],
    insert: [{ payload: async (w) => ({ response_id: await response(w), event_id: w.eventB.id, oc_rank: 1 }), allowed: NOBODY, match: (p) => ({ event_id: p.event_id as string, response_id: p.response_id as string }) }],
    update: [{ name: "member's choice", make: (w) => choice(w), patch: () => ({ oc_rank: 3 }), allowed: NOBODY }],
    delete: [{ name: "member's choice", make: (w) => choice(w), allowed: NOBODY }],
  },
];

SPECS_EXTRA.push({
  table: "event_chat_members",
  select: [{ name: "member of A's space", make: async (w) => { await admin.from("event_chat_members").upsert({ event_id: w.eventA.id, email: USERS.oc.email }); return { event_id: w.eventA.id, email: USERS.oc.email }; }, allowed: NOBODY }],
  insert: [{ payload: (w) => ({ event_id: w.eventA.id, email: "intruder@esnmesa.org" }), allowed: NOBODY, match: (p) => ({ email: p.email as string }) }],
  update: [{ name: "member of A's space", make: async (w) => { await admin.from("event_chat_members").upsert({ event_id: w.eventA.id, email: USERS.oc.email }); return { event_id: w.eventA.id, email: USERS.oc.email }; }, patch: () => ({ email: "x@esnmesa.org" }), allowed: NOBODY }],
  delete: [{ name: "member of A's space", make: async (w) => { await admin.from("event_chat_members").upsert({ event_id: w.eventA.id, email: USERS.helper.email }); return { event_id: w.eventA.id, email: USERS.helper.email }; }, allowed: NOBODY }],
});

const chatStatusOf = async (w: { eventA: { id: string } }) => {
  await admin.from("event_chat_status").upsert({ event_id: w.eventA.id, message_name: "spaces/X/messages/1", content_hash: "x" });
  return { event_id: w.eventA.id };
};
SPECS_EXTRA.push({
  table: "event_chat_status",
  select: [{ name: "A's status message", make: chatStatusOf, allowed: NOBODY }],
  insert: [{ payload: (w) => ({ event_id: w.eventB.id, message_name: "spaces/X/messages/2", content_hash: "x" }), allowed: NOBODY, match: (p) => ({ event_id: p.event_id as string }) }],
  update: [{ name: "A's status message", make: chatStatusOf, patch: () => ({ pinned: true }), allowed: NOBODY }],
  delete: [{ name: "A's status message", make: chatStatusOf, allowed: NOBODY }],
});

const STAFF_A: Role[] = [...TEAM, "oc", "helper"];
async function descriptionOf(eventId: string, published = false): Promise<Match> {
  await admin.from("descriptions").upsert({ event_id: eventId, fields: { title: "RLS" }, ...(published ? { status: "published", published_at: new Date().toISOString() } : { status: "draft", published_at: null }) });
  return { event_id: eventId };
}
const versionOf = (eventId: string) => insertRow("description_versions", { event_id: eventId, version: 1, kind: "submitted", fields: {} });
const reviewOf = (eventId: string) => insertRow("reviews", { event_id: eventId, reviewer: USERS.comms.email, decision: "approved", version: 1 });

SPECS_EXTRA.push(
  {
    table: "descriptions",
    select: [
      { name: "draft of event A", make: (w) => descriptionOf(w.eventA.id), allowed: STAFF_A },
      { name: "published description of event B", make: (w) => descriptionOf(w.eventB.id, true), allowed: MEMBERS },
    ],
    insert: [{ payload: (w) => ({ event_id: w.eventD.id, fields: {} }), allowed: NOBODY, match: (p) => ({ event_id: p.event_id as string }) }],
    update: [
      { name: "draft of event A", make: (w) => descriptionOf(w.eventA.id), patch: () => ({ status: "approved" }), allowed: NOBODY },
      { name: "published of event B", make: (w) => descriptionOf(w.eventB.id, true), patch: () => ({ fields: { title: "x" } }), allowed: NOBODY },
    ],
    delete: [{ name: "draft of event A", make: (w) => descriptionOf(w.eventA.id), allowed: NOBODY }],
  },
  {
    table: "description_versions",
    select: [
      { name: "version of event A", make: (w) => versionOf(w.eventA.id), allowed: STAFF_A },
      { name: "version of event B", make: (w) => versionOf(w.eventB.id), allowed: TEAM },
    ],
    insert: [{ payload: (w) => ({ event_id: w.eventA.id, version: 9, kind: "published", fields: {} }), allowed: NOBODY, match: () => ({ version: 9 }) }],
    update: [{ name: "version of event A", make: (w) => versionOf(w.eventA.id), patch: () => ({ text: "forged" }), allowed: NOBODY }],
    delete: [{ name: "version of event A", make: (w) => versionOf(w.eventA.id), allowed: NOBODY }],
  },
  {
    table: "reviews",
    select: [
      { name: "review of event A", make: (w) => reviewOf(w.eventA.id), allowed: STAFF_A },
      { name: "review of event B", make: (w) => reviewOf(w.eventB.id), allowed: TEAM },
    ],
    insert: [{ payload: (w) => ({ id: uid(), event_id: w.eventA.id, reviewer: "x@esnmesa.org", decision: "approved", version: 1 }), allowed: NOBODY, match: (p) => ({ id: p.id as string }) }],
    update: [{ name: "review of event A", make: (w) => reviewOf(w.eventA.id), patch: () => ({ decision: "changes_requested" }), allowed: NOBODY }],
    delete: [{ name: "review of event A", make: (w) => reviewOf(w.eventA.id), allowed: NOBODY }],
  }
);

const participantOf = (eventId: string) =>
  insertRow("participants", { event_id: eventId, first_name: "RLS", last_name: "Test", notice_version: "2026-10-23", terms_version: "2026-10-23" });
async function statOf(eventId: string): Promise<Match> {
  await admin.from("event_stats").upsert({ event_id: eventId, question: "esn_card", answer: "yes", total: 1 });
  return { event_id: eventId, question: "esn_card", answer: "yes" };
}

SPECS_EXTRA.push(
  {
    table: "attendance_lists",
    select: [
      { name: "list of event A", make: async (w) => ({ event_id: w.eventA.id }), allowed: STAFF_A },
      { name: "list of event B", make: async (w) => ({ event_id: w.eventB.id }), allowed: TEAM },
    ],
    insert: [{ payload: (w) => ({ event_id: w.eventD.id }), allowed: NOBODY, match: (p) => ({ event_id: p.event_id as string }) }],
    update: [
      { name: "risk notice of event A", make: async (w) => ({ event_id: w.eventA.id }), patch: () => ({ risk_notice: "Careful" }), allowed: NOBODY },
      { name: "risk notice of event B", make: async (w) => ({ event_id: w.eventB.id }), patch: () => ({ risk_notice: "Careful" }), allowed: NOBODY },
    ],
    delete: [{ name: "list of event A", make: async (w) => ({ event_id: w.eventA.id }), allowed: NOBODY }],
  },
  {
    table: "participants",
    select: [
      { name: "sign-in at event A (open list)", make: (w) => participantOf(w.eventA.id), allowed: ["oc", "helper", "events", ...BOARD_READ] },
      { name: "sign-in at event B (open list)", make: (w) => participantOf(w.eventB.id), allowed: ["events", ...BOARD_READ] },
    ],
    insert: [
      {
        payload: (w) => ({ id: uid(), event_id: w.eventA.id, first_name: "X", last_name: "Y", notice_version: "2026-10-23", terms_version: "2026-10-23" }),
        allowed: NOBODY,
        match: (p) => ({ id: p.id as string }),
      },
    ],
    update: [{ name: "sign-in at event A", make: (w) => participantOf(w.eventA.id), patch: () => ({ first_name: "Changed" }), allowed: NOBODY }],
    delete: [{ name: "sign-in at event A", make: (w) => participantOf(w.eventA.id), allowed: NOBODY }],
  },
  {
    table: "event_stats",
    select: [{ name: "counts of event A", make: (w) => statOf(w.eventA.id), allowed: NOBODY }],
    insert: [{ payload: (w) => ({ event_id: w.eventA.id, question: "nationality", answer: "XX", total: 9 }), allowed: NOBODY, match: () => ({ answer: "XX" }) }],
    update: [{ name: "counts of event A", make: (w) => statOf(w.eventA.id), patch: () => ({ total: 999 }), allowed: NOBODY }],
    delete: [{ name: "counts of event A", make: (w) => statOf(w.eventA.id), allowed: NOBODY }],
  }
);

const FINANCE: Role[] = ["finance", "treasurer"];
const CLAIMANT_A: Role[] = [...FINANCE, "helper"];
/** Finance's records: executives read them too (review C4) – not the bank details. */
// Claims: Finance, the claimant and the Board (round 2026-12-19: no longer every executive).
const OVERSIGHT_A: Role[] = [...CLAIMANT_A, ...BOARD_READ];

async function policyV1() {
  const { data: pol } = await admin.from("reimbursement_policies").select("id, version").eq("version", 1).single();
  const { data: rule } = await admin.from("reimbursement_rules").select("id").eq("policy_id", pol!.id).eq("expense_kind", "ticket").eq("event_type", "standard").single();
  return { policy_id: pol!.id, policy_version: pol!.version, rule_id: rule!.id };
}
const receiptOf = (eventId: string) =>
  insertRow("receipts", { event_id: eventId, claimant_id: USERS.helper.id, expense_kind: "ticket", vendor: "RLS", amount_cents: 100, purchased_on: "2026-11-01" });
async function claimOf(eventId: string): Promise<Match> {
  const receipt = await receiptOf(eventId);
  return insertRow("reimbursements", {
    receipt_id: receipt.id as string, event_id: eventId, claimant_id: USERS.helper.id, claimant_role: "helper", category: "team_costs", suggested_cents: 50, ...(await policyV1()),
  });
}
async function payoutOf(eventId: string): Promise<Match> {
  const claim = await claimOf(eventId);
  await admin.from("payout_details").insert({ reimbursement_id: claim.id as string, iban: "DE89370400440532013000", account_holder: "RLS" });
  return { reimbursement_id: claim.id };
}
/** The member's IBAN saved on their profile (round 2026-10-30): the member alone reads it. */
async function profilePayout(): Promise<Match> {
  await admin.from("profile_payout_details").upsert({ profile_id: USERS.member.id, iban: "DE89370400440532013000", account_holder: "RLS" });
  return { profile_id: USERS.member.id };
}
const preapprovalOf = (eventId: string) => insertRow("preapprovals", { event_id: eventId, requester_id: USERS.helper.id, description: "RLS", estimated_cents: 100 });
// A month of its own for every batch, counted up: random ones met twice in about one run of fifty (2026-12-26).
let batches = 0;
const batch = () => {
  const n = batches++;
  return insertRow("payout_batches", { month: `${3000 + Math.floor(n / 12)}-${String(1 + (n % 12)).padStart(2, "0")}-01` });
};
const folderOf = async (eventId: string): Promise<Match> => {
  await admin.from("event_photo_folders").upsert({ event_id: eventId, folder_id: `rls-${eventId}`, folder_url: `https://drive.google.com/drive/folders/rls-${eventId}`, folder_path: "x/y", photo_count: 2 });
  return { event_id: eventId };
};

const readOnly = (table: string, rows: Spec["select"], make: (w: World) => Promise<Match>, insert: (w: World) => Record<string, unknown>, patch: Record<string, unknown>): Spec => ({
  table: table as Spec["table"],
  select: rows,
  insert: [{ payload: (w) => insert(w), allowed: NOBODY, match: () => ({ id: "00000000-0000-0000-0000-000000000000" }) }],
  update: [{ name: "a row", make, patch: () => patch, allowed: NOBODY }],
  delete: [{ name: "a row", make, allowed: NOBODY }],
});

SPECS_EXTRA.push(
  readOnly(
    "reimbursement_policies",
    [{ name: "version 1", make: async () => ({ version: 1 }), allowed: MEMBERS }],
    async () => ({ version: 1 }),
    () => ({ version: 999, effective_from: "2030-01-01" }),
    { notes: "hacked" }
  ),
  readOnly(
    "reimbursement_rules",
    [{ name: "a rule of version 1", make: async () => ({ id: (await policyV1()).rule_id }), allowed: MEMBERS }],
    async () => ({ id: (await policyV1()).rule_id }),
    () => ({ policy_id: "00000000-0000-0000-0000-000000000000", event_type: "any", expense_kind: "ticket", category: "team_costs", oc_rate_bp: 1, helper_rate_bp: 1 }),
    { oc_cap_cents: 999999 }
  ),
  readOnly(
    "receipts",
    [
      { name: "helper's receipt at event A", make: (w) => receiptOf(w.eventA.id), allowed: OVERSIGHT_A },
      { name: "helper's receipt at event B", make: (w) => receiptOf(w.eventB.id), allowed: OVERSIGHT_A },
    ],
    (w) => receiptOf(w.eventA.id),
    (w) => ({ event_id: w.eventA.id, claimant_id: USERS.member.id, expense_kind: "ticket", vendor: "x", amount_cents: 1, purchased_on: "2026-11-01" }),
    { amount_cents: 999999 }
  ),
  readOnly(
    "reimbursements",
    [{ name: "helper's claim at event A", make: (w) => claimOf(w.eventA.id), allowed: OVERSIGHT_A }],
    (w) => claimOf(w.eventA.id),
    (w) => ({ event_id: w.eventA.id, claimant_id: USERS.member.id }),
    { status: "paid", approved_cents: 999999 }
  ),
  readOnly(
    "payout_details",
    [{ name: "helper's IBAN", make: (w) => payoutOf(w.eventA.id), allowed: CLAIMANT_A }],
    (w) => payoutOf(w.eventA.id),
    () => ({ reimbursement_id: "00000000-0000-0000-0000-000000000000", iban: "DE89370400440532013000" }),
    { iban: "DE02120300000000202051" }
  ),
  readOnly(
    "profile_payout_details",
    [{ name: "member's saved IBAN", make: () => profilePayout(), allowed: ["member"] }],
    () => profilePayout(),
    () => ({ profile_id: USERS.member.id, iban: "DE02120300000000202051", account_holder: "x" }),
    { iban: "DE02120300000000202051" }
  ),
  readOnly(
    "preapprovals",
    [{ name: "helper's request", make: (w) => preapprovalOf(w.eventA.id), allowed: OVERSIGHT_A }],
    (w) => preapprovalOf(w.eventA.id),
    (w) => ({ event_id: w.eventA.id, requester_id: USERS.member.id, description: "x", estimated_cents: 1 }),
    { status: "approved" }
  ),
  readOnly("payout_batches", [{ name: "a batch", make: () => batch(), allowed: [...FINANCE, ...BOARD_READ] }], () => batch(), () => ({ month: "2999-01-01" }), { status: "paid" }),
  // The event's Drive folder and photo count (brief 2026-10-29, A): written by jobs and definer functions only.
  {
    table: "event_photo_folders",
    column: "folder_url",
    select: [
      { name: "folder of event A", make: (w) => folderOf(w.eventA.id), allowed: STAFF_A },
      { name: "folder of event B", make: (w) => folderOf(w.eventB.id), allowed: TEAM },
    ],
    insert: [{ payload: (w) => ({ event_id: w.eventD.id, photo_count: 5 }), allowed: NOBODY, match: (p) => ({ event_id: p.event_id as string }) }],
    update: [
      { name: "count of A", make: (w) => folderOf(w.eventA.id), patch: () => ({ photo_count: 999 }), allowed: NOBODY },
      { name: "tick of A", make: (w) => folderOf(w.eventA.id), patch: () => ({ marked_uploaded_at: new Date().toISOString() }), allowed: NOBODY },
    ],
    delete: [{ name: "folder of A", make: (w) => folderOf(w.eventA.id), allowed: NOBODY }],
  }
);

// ESN Activities (brief 2026-10-29, B): the report like the hand-in; the
// upload status for Comms, Events and executives only; tokens their owner's.
const reportOf = async (eventId: string): Promise<Match> => {
  await admin.from("event_reports").upsert({ event_id: eventId, intl_participants: 10, organizers: 2, went_well: "RLS" });
  return { event_id: eventId };
};
const uploadOf = async (eventId: string): Promise<Match> => {
  await admin.from("esn_uploads").upsert({ event_id: eventId, activity_url: "https://activities.esn.org/activity/rls-1", via: "manual", uploaded_by: "comms@esnmesa.org" });
  return { event_id: eventId };
};
const tokenOf = async (owner: string): Promise<Match> => {
  const hash = crypto.createHash("sha256").update(uid()).digest("hex");
  return insertRow("esn_access_tokens", { profile_id: owner, label: "RLS", token_hash: hash, token_prefix: "mesa_esn_RLS", expires_at: "2999-01-01T00:00:00Z" });
};
/** ESN Activities: the executive board (every position, round 2026-12-19). */
const ESN_READERS: Role[] = EXECUTIVE_BOARD;

// The playbook (2026-12-21): who reads the event reads it (written for the next organisers); written only through save_event_playbook().
const playbookOf = async (eventId: string): Promise<Match> => {
  await admin.from("event_playbooks").upsert({ event_id: eventId, materials: [{ name: "RLS", qty: "", note: "", ready: false }] });
  return { event_id: eventId };
};

SPECS_EXTRA.push(
  {
    table: "event_playbooks",
    select: [
      { name: "playbook of event A", make: (w) => playbookOf(w.eventA.id), allowed: MEMBERS },
      { name: "playbook of the draft event", make: (w) => playbookOf(w.eventD.id), allowed: TEAM },
    ],
    insert: [{ payload: (w) => ({ event_id: w.eventB.id, prep: [] }), allowed: NOBODY, match: (p) => ({ event_id: p.event_id as string }) }],
    update: [{ name: "playbook of A", make: (w) => playbookOf(w.eventA.id), patch: () => ({ materials: [] }), allowed: NOBODY }],
    delete: [{ name: "playbook of A", make: (w) => playbookOf(w.eventA.id), allowed: NOBODY }],
  },
  {
    table: "event_workspaces",
    column: "files",
    select: [
      { name: "workspace of event A", make: async (w) => { await admin.from("event_workspaces").upsert({ event_id: w.eventA.id, folder_id: "fakefolder-rls" }); return { event_id: w.eventA.id }; }, allowed: MEMBERS },
      { name: "workspace of the draft event", make: async (w) => { await admin.from("event_workspaces").upsert({ event_id: w.eventD.id, folder_id: "fakefolder-rls-d" }); return { event_id: w.eventD.id }; }, allowed: TEAM },
    ],
    insert: [{ payload: (w) => ({ event_id: w.eventB.id, folder_id: "x" }), allowed: NOBODY, match: (p) => ({ event_id: p.event_id as string }) }],
    update: [{ name: "workspace of A", make: async (w) => { await admin.from("event_workspaces").upsert({ event_id: w.eventA.id, folder_id: "fakefolder-rls" }); return { event_id: w.eventA.id }; }, patch: () => ({ folder_url: "https://evil.example" }), allowed: NOBODY }],
    delete: [{ name: "workspace of A", make: async (w) => { await admin.from("event_workspaces").upsert({ event_id: w.eventA.id, folder_id: "fakefolder-rls" }); return { event_id: w.eventA.id }; }, allowed: NOBODY }],
  },
  {
    table: "event_reports",
    select: [
      { name: "report of event A", make: (w) => reportOf(w.eventA.id), allowed: STAFF_A },
      { name: "report of event B", make: (w) => reportOf(w.eventB.id), allowed: TEAM },
    ],
    insert: [{ payload: (w) => ({ event_id: w.eventD.id, intl_participants: 1, organizers: 1, went_well: "x" }), allowed: NOBODY, match: (p) => ({ event_id: p.event_id as string }) }],
    update: [{ name: "report of A", make: (w) => reportOf(w.eventA.id), patch: () => ({ intl_participants: 999 }), allowed: NOBODY }],
    delete: [{ name: "report of A", make: (w) => reportOf(w.eventA.id), allowed: NOBODY }],
  },
  {
    table: "esn_uploads",
    select: [{ name: "upload of event A", make: (w) => uploadOf(w.eventA.id), allowed: ESN_READERS }],
    insert: [{ payload: (w) => ({ event_id: w.eventD.id, activity_url: "https://activities.esn.org/activity/x-1", via: "manual", uploaded_by: "x" }), allowed: NOBODY, match: (p) => ({ event_id: p.event_id as string }) }],
    update: [{ name: "upload of A", make: (w) => uploadOf(w.eventA.id), patch: () => ({ uploaded_by: "forged" }), allowed: NOBODY }],
    delete: [{ name: "upload of A", make: (w) => uploadOf(w.eventA.id), allowed: NOBODY }],
  },
  {
    table: "esn_access_tokens",
    select: [
      { name: "Comms member's token", make: () => tokenOf(USERS.comms.id), allowed: ["comms"] },
      { name: "member's token", make: () => tokenOf(USERS.member.id), allowed: ["member"] },
    ],
    insert: [
      {
        name: "own token",
        payload: (_w, role) => ({ id: uid(), profile_id: userOf(role).id, label: "RLS", token_hash: "0".repeat(64), token_prefix: "x", expires_at: "2999-01-01T00:00:00Z" }),
        allowed: NOBODY,
        match: (p) => ({ id: p.id as string }),
      },
    ],
    update: [{ name: "Comms member's token", make: () => tokenOf(USERS.comms.id), patch: () => ({ expires_at: "3999-01-01T00:00:00Z", revoked_at: null }), allowed: NOBODY }],
    delete: [{ name: "Comms member's token", make: () => tokenOf(USERS.comms.id), allowed: NOBODY }],
  }
);

export async function cleanupExtra() {
  await admin.from("event_ideas").delete().like("title", "RLS%");
  const { data: claims } = await admin.from("reimbursements").select("id, receipt_id").eq("claimant_id", USERS.helper.id).eq("suggested_cents", 50);
  if (claims?.length) await admin.from("reimbursements").delete().in("id", claims.map((c) => c.id));
  await admin.from("receipts").delete().eq("vendor", "RLS");
  await admin.from("payout_batches").delete().gte("month", "3000-01-01");
  await admin.from("esn_access_tokens").delete().eq("label", "RLS");
}

// Comms' advertising to-do list (round 2026-12-19): Comms, Events and the
// Board read it, the person a task is for too; written only through
// Comms' functions.
const todoOf = async (eventId: string, assignee: string | null = null): Promise<Match> => {
  const { data } = await admin.from("comms_todos").insert({ event_id: eventId, what: "RLS", assignee_email: assignee, due_at: "2999-01-01T10:00:00Z" }).select("id").single();
  return { id: data!.id };
};

SPECS_EXTRA.push({
  table: "comms_todos",
  select: [
    { name: "a to-do of A", make: (w) => todoOf(w.eventA.id), allowed: ["comms", "events", ...BOARD_READ] },
    { name: "a to-do for the member", make: (w) => todoOf(w.eventA.id, USERS.member.email), allowed: ["comms", "events", ...BOARD_READ, "member"] },
  ],
  insert: [{ payload: (w) => ({ id: uid(), event_id: w.eventA.id, what: "RLS", due_at: "2999-01-01T10:00:00Z" }), allowed: NOBODY, match: (p) => ({ id: p.id as string }) }],
  update: [{ name: "a to-do of A", make: (w) => todoOf(w.eventA.id), patch: () => ({ what: "changed" }), allowed: NOBODY }],
  delete: [{ name: "a to-do of A", make: (w) => todoOf(w.eventA.id), allowed: NOBODY }],
});

export async function cleanupPublishing() {
  await admin.from("comms_todos").delete().in("what", ["RLS", "changed"]);
}

// Appreciation (2026-12-13): sugar notes, their reactions, reports and
// unread marks, participant feedback and its throttle are read and written
// only through security-definer functions (tests/db/appreciation.test.ts):
// no role reaches the tables themselves, not even the recipient.
const RLS_SUGAR = "RLS sugar note";
const sugarNote = () =>
  insertRow("sugar_notes", { author_member_id: USERS.member.id, recipient_member_id: USERS.oc.id, body: RLS_SUGAR, status: "visible", visibility: "public", semester: "2026-2" });
const sugarReaction = async (): Promise<Match> => {
  const note = (await sugarNote()).id as string;
  await insertRow("sugar_reactions", { note_id: note, member_id: USERS.helper.id, kind: "heart" }, "note_id");
  return { note_id: note, member_id: USERS.helper.id, kind: "heart" };
};
const sugarReport = async (): Promise<Match> => insertRow("sugar_reports", { note_id: (await sugarNote()).id, reporter_member_id: USERS.helper.id, reason: "RLS" });
const sugarSeen = async (): Promise<Match> => {
  await admin.from("sugar_seen").upsert({ profile_id: USERS.oc.id, board: "me", seen_at: new Date().toISOString() });
  return { profile_id: USERS.oc.id, board: "me" };
};
const feedbackRow = async (w: World): Promise<Match> => insertRow("event_feedback", { event_id: w.eventA.id, attendee_key: uid(), rating: 4 });
const throttleRow = async (): Promise<Match> => {
  const bucket = `rls:${uid()}`;
  await insertRow("feedback_throttle", { bucket }, "bucket");
  return { bucket };
};

SPECS_EXTRA.push(
  {
    table: "sugar_notes",
    select: [{ name: "a public note to the OC", make: sugarNote, allowed: NOBODY }],
    insert: [
      {
        payload: (_w, role) => ({ id: uid(), author_member_id: userOf(role).id, recipient_member_id: USERS.oc.id, body: RLS_SUGAR, status: "visible", semester: "2026-2" }),
        allowed: NOBODY,
        match: (p) => ({ id: p.id as string }),
      },
    ],
    update: [{ name: "a public note to the OC", make: sugarNote, patch: () => ({ status: "hidden" }), allowed: NOBODY }],
    delete: [{ name: "a public note to the OC", make: sugarNote, allowed: NOBODY }],
  },
  {
    table: "sugar_reactions",
    select: [{ name: "a heart", make: sugarReaction, allowed: NOBODY }],
    insert: [
      {
        payload: async (_w, role) => ({ note_id: (await sugarNote()).id, member_id: userOf(role).id, kind: "clap" }),
        allowed: NOBODY,
        match: (p) => ({ note_id: p.note_id as string }),
      },
    ],
    update: [{ name: "a heart", make: sugarReaction, patch: () => ({ kind: "laugh" }), allowed: NOBODY }],
    delete: [{ name: "a heart", make: sugarReaction, allowed: NOBODY }],
  },
  {
    table: "sugar_reports",
    select: [{ name: "a report", make: sugarReport, allowed: NOBODY }],
    insert: [
      {
        payload: async (_w, role) => ({ id: uid(), note_id: (await sugarNote()).id, reporter_member_id: userOf(role).id, reason: "RLS" }),
        allowed: NOBODY,
        match: (p) => ({ id: p.id as string }),
      },
    ],
    update: [{ name: "a report", make: sugarReport, patch: () => ({ resolution: "kept", resolved_at: new Date().toISOString() }), allowed: NOBODY }],
    delete: [{ name: "a report", make: sugarReport, allowed: NOBODY }],
  },
  {
    table: "sugar_seen",
    select: [{ name: "the OC's mark", make: sugarSeen, allowed: NOBODY }],
    insert: [{ payload: (_w, role) => ({ profile_id: userOf(role).id, board: "comms" }), allowed: NOBODY, match: (p) => ({ profile_id: p.profile_id as string, board: "comms" }) }],
    update: [{ name: "the OC's mark", make: sugarSeen, patch: () => ({ seen_at: "2000-01-01T00:00:00Z" }), allowed: NOBODY }],
    delete: [{ name: "the OC's mark", make: sugarSeen, allowed: NOBODY }],
  },
  {
    table: "event_feedback",
    select: [{ name: "a rating of A", make: feedbackRow, allowed: NOBODY }],
    insert: [{ payload: (w) => ({ id: uid(), event_id: w.eventA.id, attendee_key: uid(), rating: 5 }), allowed: NOBODY, match: (p) => ({ id: p.id as string }) }],
    update: [{ name: "a rating of A", make: feedbackRow, patch: () => ({ rating: 1 }), allowed: NOBODY }],
    delete: [{ name: "a rating of A", make: feedbackRow, allowed: NOBODY }],
  },
  {
    table: "feedback_throttle",
    select: [{ name: "a request", make: throttleRow, allowed: NOBODY }],
    insert: [{ payload: () => ({ bucket: `rls:${uid()}` }), allowed: NOBODY, match: (p) => ({ bucket: p.bucket as string }) }],
    update: [{ name: "a request", make: throttleRow, patch: () => ({ at: "2000-01-01T00:00:00Z" }), allowed: NOBODY }],
    delete: [{ name: "a request", make: throttleRow, allowed: NOBODY }],
  }
);

export async function cleanupAppreciation() {
  await admin.from("sugar_notes").delete().eq("body", RLS_SUGAR);
  await admin.from("sugar_seen").delete().eq("profile_id", USERS.oc.id);
  await admin.from("feedback_throttle").delete().like("bucket", "rls:%");
}

// Feedback on the app (round 2026-12-20): IT reads all of it, a member their
// own; written only through public.send_app_feedback() / check_app_feedback().
const RLS_FEEDBACK = "RLS app feedback";
SPECS_EXTRA.push({
  table: "app_feedback",
  select: [
    { name: "another member's feedback", make: () => insertRow("app_feedback", { profile_id: USERS.oc.id, message: RLS_FEEDBACK }), allowed: ["admin", "oc"] },
    { name: "the member's own feedback", make: () => insertRow("app_feedback", { profile_id: USERS.member.id, message: RLS_FEEDBACK }), allowed: ["admin", "member"] },
  ],
  insert: [{ payload: () => ({ id: uid(), profile_id: USERS.member.id, message: RLS_FEEDBACK }), allowed: NOBODY, match: (p) => ({ id: p.id as string }) }],
  update: [{ name: "feedback", make: () => insertRow("app_feedback", { profile_id: USERS.member.id, message: RLS_FEEDBACK }), patch: () => ({ message: "changed" }), allowed: NOBODY }],
  delete: [{ name: "feedback", make: () => insertRow("app_feedback", { profile_id: USERS.member.id, message: RLS_FEEDBACK }), allowed: NOBODY }],
});

export async function cleanupAppFeedback() {
  await admin.from("app_feedback").delete().in("message", [RLS_FEEDBACK, "changed"]);
}
