// The readable side of a backup (round 2026-12-19): CSV files and the
// tables people open in Google Sheets, built from a dump of the database.
// Pure functions (tests/unit/backup.test.ts). The idea: if the app ever
// stops – broken, switched off, replaced – the organisation keeps working
// from these files on Drive, without anyone knowing the database.
import { plainLinks } from "@/lib/description/template";
import { formatDate, formatDateTime } from "@/lib/dates";

export type Row = Record<string, unknown>;
/** Table name → its rows, as public.backup_table() returns them. */
export type Dump = Record<string, Row[]>;

/** A cell as text: objects as JSON, null as empty. */
function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return JSON.stringify(v);
}

/**
 * RFC 4180 CSV with a header line. Text that a spreadsheet would run as a
 * formula (= + - @ at the start) gets a leading apostrophe.
 */
export function toCsv(rows: Row[], columns?: string[]): string {
  const cols = columns ?? [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const esc = (v: unknown) => {
    let s = cellText(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.map(esc).join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\r\n") + "\r\n";
}

const euro = (cents: unknown) => (typeof cents === "number" ? (cents / 100).toFixed(2) : "");
const day = (iso: unknown) => (typeof iso === "string" && iso ? formatDate(iso) : "");
const when = (iso: unknown) => (typeof iso === "string" && iso ? formatDateTime(iso) : "");
const str = (v: unknown) => (typeof v === "string" ? v : v === null || v === undefined ? "" : String(v));

/** A readable table: a title for the file and its rows (columns in order). */
export interface Sheet {
  name: string;
  columns: string[];
  rows: Row[];
}

function index<T extends Row>(rows: T[] | undefined, key = "id"): Map<string, T> {
  return new Map((rows ?? []).map((r) => [String(r[key]), r]));
}

/** The readable tables people work from if the app is gone. */
export function readableSheets(d: Dump): Sheet[] {
  const profiles = index(d.profiles);
  const name = (id: unknown) => {
    const p = profiles.get(String(id));
    return p ? str(p.full_name) || str(p.email) : "";
  };
  const events = [...(d.events ?? [])].sort((a, b) => str(a.starts_at).localeCompare(str(b.starts_at)));
  const eventById = index(d.events);
  const internalById = index(d.internal_events);
  const titleOf = (eventId: unknown, internalId?: unknown) => {
    const e = eventById.get(String(eventId)) ?? internalById.get(String(internalId));
    return e ? `${str(e.title)} (${day(e.starts_at)})` : "";
  };
  const staff = (eventId: unknown, role: "oc" | "helper") =>
    (d.assignments ?? [])
      .filter((a) => a.event_id === eventId && a.role === role && a.status === "active")
      .map((a) => name(a.profile_id))
      .join(", ");
  const signedIn = new Map<string, number>();
  for (const p of d.participants ?? []) signedIn.set(String(p.event_id), (signedIn.get(String(p.event_id)) ?? 0) + 1);
  const budgets = index(d.event_budgets, "event_id");
  const descriptions = index(d.descriptions, "event_id");
  const costsOf = (b: Row | undefined) => (Array.isArray(b?.costs) ? (b!.costs as Row[]) : []);
  const costTotal = (b: Row | undefined) => costsOf(b).reduce((s, c) => s + (typeof c.amount_cents === "number" ? c.amount_cents : Number(c.amount_cents) || 0), 0);

  const sheets: Sheet[] = [];

  sheets.push({
    name: "Events",
    columns: ["Date", "Title", "Type", "Status", "Location", "Price (€)", "OC", "Helpers", "Signed in", "Budget", "Description", "pretix"],
    rows: events.map((e) => ({
      Date: when(e.starts_at),
      Title: str(e.title),
      Type: str(e.event_type ?? e.type),
      Status: str(e.status),
      Location: str(e.location),
      "Price (€)": euro(e.price_cents),
      OC: staff(e.id, "oc"),
      Helpers: staff(e.id, "helper"),
      "Signed in": signedIn.get(String(e.id)) ?? "",
      Budget: str(budgets.get(String(e.id))?.status),
      Description: str(descriptions.get(String(e.id))?.status),
      pretix: e.pretix_slug ? str(e.pretix_slug) : "",
    })),
  });

  // Attendance for funding: the counted answers per event (never per person).
  const stats = new Map<string, Map<string, number>>();
  for (const s of d.event_stats ?? []) {
    const m = stats.get(String(s.event_id)) ?? new Map<string, number>();
    m.set(`${s.question}:${s.answer}`, Number(s.total) || 0);
    stats.set(String(s.event_id), m);
  }
  const answerCols: Array<[string, string]> = [
    ["LMU", "university:LMU"],
    ["TUM", "university:TUM"],
    ["Other university", "university:Other"],
    ["Erasmus+", "exchange_program:Erasmus+"],
    ["LMUexchange", "exchange_program:LMUexchange"],
    ["Full-time degree", "exchange_program:Full-time degree"],
    ["Other programme", "exchange_program:Other"],
    ["ESNcard yes", "esn_card:yes"],
    ["ESNcard no", "esn_card:no"],
  ];
  sheets.push({
    name: "Attendance",
    columns: ["Date", "Event", "Signed in", ...answerCols.map(([c]) => c), "Nationalities"],
    rows: events
      .filter((e) => signedIn.has(String(e.id)) || stats.has(String(e.id)))
      .map((e) => {
        const m = stats.get(String(e.id)) ?? new Map<string, number>();
        const nat = [...m.entries()]
          .filter(([k]) => k.startsWith("nationality:"))
          .sort((a, b) => b[1] - a[1])
          .map(([k, n]) => `${k.slice(12)} ${n}`)
          .join(", ");
        return {
          Date: day(e.starts_at),
          Event: str(e.title),
          "Signed in": signedIn.get(String(e.id)) ?? 0,
          ...Object.fromEntries(answerCols.map(([c, k]) => [c, m.get(k) ?? 0])),
          Nationalities: nat,
        };
      }),
  });

  sheets.push({
    name: "Budgets",
    columns: ["Event", "Status", "Price (€)", "ESNcard price (€)", "Expected participants", "Expected income (€)", "Costs (€)", "Cost lines", "Reason", "Finance remarks", "Reviewed by", "Reviewed"],
    rows: (d.event_budgets ?? []).map((b) => ({
      Event: titleOf(b.event_id),
      Status: str(b.status),
      "Price (€)": euro(b.price_cents),
      "ESNcard price (€)": euro(b.esncard_price_cents),
      "Expected participants": b.expected_participants ?? "",
      "Expected income (€)": euro(b.expected_income_cents),
      "Costs (€)": euro(costTotal(b)),
      "Cost lines": costsOf(b)
        .map((c) => `${str(c.label)}: ${euro(Number(c.amount_cents))}`)
        .join("; "),
      Reason: str(b.reason),
      "Finance remarks": str(b.remarks),
      "Reviewed by": str(b.reviewed_by),
      Reviewed: when(b.reviewed_at),
    })),
  });

  const receipts = index(d.receipts);
  sheets.push({
    name: "Reimbursements",
    columns: ["Event", "Member", "Role", "What", "Vendor", "Bought on", "Amount (€)", "Approved (€)", "Status", "Paper receipt in", "Paid", "Note"],
    rows: (d.reimbursements ?? []).map((r) => {
      const rec = receipts.get(String(r.receipt_id));
      return {
        Event: titleOf(r.event_id),
        Member: name(r.claimant_id),
        Role: str(r.claimant_role),
        What: str(rec?.expense_kind) + (rec?.description ? ` – ${str(rec.description)}` : ""),
        Vendor: str(rec?.vendor),
        "Bought on": str(rec?.purchased_on),
        "Amount (€)": euro(rec?.amount_cents),
        "Approved (€)": euro(r.approved_cents ?? r.suggested_cents),
        Status: str(r.status),
        "Paper receipt in": when(rec?.beleg_received_at),
        Paid: when(r.paid_at),
        Note: str(r.finance_note || r.rejected_reason),
      };
    }),
  });

  const boxes = index(d.cash_boxes);
  sheets.push({
    name: "Cash boxes",
    columns: ["Date / what", "Box", "Before (€)", "After (€)", "Takings (€)", "ESNcards members", "ESNcards others", "Signed off by", "Checked by", "Note"],
    rows: (d.cash_reports ?? []).map((r) => ({
      "Date / what": titleOf(r.event_id, r.internal_event_id),
      Box: str(boxes.get(String(r.cash_box_id))?.name),
      "Before (€)": euro(r.opening_cents),
      "After (€)": euro(r.closing_cents),
      "Takings (€)": typeof r.opening_cents === "number" && typeof r.closing_cents === "number" ? euro(r.closing_cents - r.opening_cents) : "",
      "ESNcards members": r.esncards_internal ?? 0,
      "ESNcards others": r.esncards_external ?? 0,
      "Signed off by": str(r.closed_by),
      "Checked by": str(r.checked_by),
      Note: str(r.note),
    })),
  });

  sheets.push({
    name: "Room bookings",
    columns: ["Event", "From", "To", "People", "Size", "Needs", "Status", "Room", "Address", "HR note", "Requested by"],
    rows: (d.room_requests ?? []).map((r) => ({
      Event: titleOf(r.event_id),
      From: when(r.starts_at),
      To: when(r.ends_at),
      People: r.people ?? "",
      Size: str(r.size),
      Needs: str(r.requirements),
      Status: str(r.status),
      Room: str(r.room),
      Address: [str(r.address_street), `${str(r.address_postal_code)} ${str(r.address_city)}`.trim()].filter(Boolean).join(", "),
      "HR note": str(r.hr_note),
      "Requested by": str(r.requested_by),
    })),
  });

  const duties = [...(d.internal_events ?? [])].filter((e) => e.kind === "office_hour" || e.kind === "stammtisch").sort((a, b) => str(a.starts_at).localeCompare(str(b.starts_at)));
  const people = d.internal_event_people ?? [];
  sheets.push({
    name: "Office hours and Stammtisch",
    columns: ["When", "What", "Status", "OC", "Helpers", "Helpers needed"],
    rows: duties.map((e) => ({
      When: when(e.starts_at),
      What: str(e.title),
      Status: str(e.status),
      OC: people.filter((p) => p.internal_event_id === e.id && p.role === "oc").map((p) => name(p.profile_id)).join(", "),
      Helpers: people.filter((p) => p.internal_event_id === e.id && p.role === "helper").map((p) => name(p.profile_id)).join(", "),
      "Helpers needed": e.helpers_needed ?? "",
    })),
  });

  const roles = new Map<string, string[]>();
  for (const r of d.role_members ?? []) roles.set(String(r.email), [...new Set([...(roles.get(String(r.email)) ?? []), str(r.role)])]);
  sheets.push({
    name: "Members",
    columns: ["Name", "Email", "Roles"],
    rows: [...(d.profiles ?? [])]
      .sort((a, b) => str(a.full_name).localeCompare(str(b.full_name)))
      .map((p) => ({ Name: str(p.full_name), Email: str(p.email), Roles: (roles.get(String(p.email)) ?? []).sort().join(", ") })),
  });

  return sheets;
}

const html = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Every event's description as one document (newest first): the published text, else the approved, else the draft's title. */
export function descriptionsDocument(d: Dump, title: string): string {
  const descriptions = index(d.descriptions, "event_id");
  const events = [...(d.events ?? [])].sort((a, b) => str(b.starts_at).localeCompare(str(a.starts_at)));
  const parts = events.map((e) => {
    const desc = descriptions.get(String(e.id));
    const text = str(desc?.published_text) || str(desc?.approved_text);
    const body = text ? `<p>${html(plainLinks(text)).replace(/\n/g, "<br>")}</p>` : `<p><i>No approved description (${html(str(desc?.status) || "none")}).</i></p>`;
    return `<h2>${html(str(e.title))} – ${html(day(e.starts_at))}</h2>${body}`;
  });
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${html(title)}</title></head><body><h1>${html(title)}</h1>${parts.join("\n")}</body></html>`;
}

/** The read-me at the top of every backup: what is where and how to restore. */
export function readmeDocument(stamp: string, tables: Array<{ name: string; rows: number }>): string {
  const list = tables.map((t) => `<li>${html(t.name)}: ${t.rows} rows</li>`).join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Read me</title></head><body>
<h1>MESA Events Platform – backup of ${html(stamp)}</h1>
<p>Written every night by the platform. Nothing here needs the app to be read.</p>
<h2>What is in this folder</h2>
<ul>
<li><b>Readable</b> – Google Sheets: events, attendance numbers for funding, event budgets, reimbursements, cash boxes, room bookings, office hours and Stammtisch, members. And a Google Doc with every event's description. Copy them and keep working in Sheets if the app is not there.</li>
<li><b>Tables (CSV)</b> – every table of the database as a CSV file (opens in any spreadsheet program).</li>
<li><b>database.json</b> – the whole database in one file, for a restore.</li>
</ul>
<h2>Restore</h2>
<ol>
<li>Set up an empty Supabase project with the app's migrations (<code>supabase db push</code>).</li>
<li>Download database.json and run <code>node scripts/backup-restore.mjs database.json &gt; restore.sql</code>.</li>
<li><code>psql "$DATABASE_URL" -f restore.sql</code> (it disables triggers while loading and keeps every id).</li>
</ol>
<p>Not in the backup on purpose: bank details (IBAN, PayPal) and personal access tokens – members enter them again.</p>
<h2>Tables</h2><ul>${list}</ul>
</body></html>`;
}
