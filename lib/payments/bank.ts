// Bank statements (round 2026-12-14): the CSV export of Sparkasse online
// banking, "CSV-CAMT" or "CSV-MT940". One row per booking; booked ones in
// euro are imported, pending ones ("vorgemerkt") come with a later export.
// Columns are found by name, with and without umlauts, so a new version of
// the export or another German bank mostly works too.
//
// The export has no ID per booking. One is made from the day, the amount
// and the other side's name, so exports that overlap import nothing twice.
//
// Bank details of the other side are neither sent nor stored: the app
// deletes those of claims after the payout, and a statement must not bring
// them back. Pure, runs in the browser (tests/unit/bank.test.ts).
import { column, parseAmount, parseCsv, parseDate } from "./csv";

/** One booking as the import sends it to the server. */
export interface BankRow {
  id: string;
  /** Booking day, "2026-11-11". */
  day: string;
  /** "GUTSCHR. UEBERWEISUNG", "FOLGELASTSCHRIFT", "ENTGELTABSCHLUSS" … */
  type: string;
  name: string;
  /** Incoming > 0, outgoing < 0. */
  amount: number;
  purpose: string;
  /** The payer's own reference (End-to-End), if any. */
  reference: string;
}

export interface BankParse {
  /** Oldest first. */
  rows: BankRow[];
  skipped: Array<{ line: number; reason: string }>;
  from: string | null;
  to: string | null;
  /** The balance after the latest booking – only when the file has such a column (Sparkasse's has none). */
  balance: { cents: number; day: string } | null;
  /** The last four characters of each account the file is of. */
  accounts: string[];
  /** Columns a statement must have that the file lacks (another report was chosen). */
  missing: string[];
}

const H = {
  account: ["auftragskonto", "iban auftragskonto"],
  day: ["buchungstag", "buchungsdatum", "buchung"],
  value: ["valutadatum", "wertstellung", "valuta"],
  type: ["buchungstext", "umsatzart", "vorgang"],
  purpose: ["verwendungszweck"],
  reference: ["kundenreferenz (end-to-end)", "kundenreferenz"],
  name: [
    "beguenstigter/zahlungspflichtiger",
    "beguenstigter / zahlungspflichtiger",
    "auftraggeber/beguenstigter",
    "auftraggeber / beguenstigter",
    "name zahlungsbeteiligter",
    "auftraggeber/empfaenger",
  ],
  amount: ["betrag", "betrag (eur)", "betrag (€)", "umsatz"],
  currency: ["waehrung"],
  info: ["info"],
  balance: ["saldo nach buchung", "saldo", "kontostand"],
} as const;

type Field = keyof typeof H;

const fold = (s: string) => s.normalize("NFC").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");

/** A name for comparing: "Müller, Anna" and "ANNA MUELLER" → the same words. */
export function nameWords(name: string): string[] {
  return fold(name)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1);
}

/** The text of a statement file: UTF-8, or Windows-1252 as Sparkasse has written it for years. */
export function decodeStatement(bytes: ArrayBuffer | Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** An IBAN in running text becomes "(IBAN)". */
export function withoutIbans(text: string): string {
  return text.replace(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/gi, (m) => ((m.match(/\d/g) ?? []).length >= 12 ? "(IBAN)" : m));
}

/** MT940 writes "EREF+… SVWZ+text": only the text (SVWZ) is for people. */
function purposeOf(raw: string): { text: string; reference: string } {
  const part = (tag: string) => raw.match(new RegExp(`${tag}\\+\\s*(.*?)\\s*(?=(?:EREF|KREF|MREF|CRED|DEBT|SVWZ|ABWA|ABWE|IBAN|BIC)\\+|$)`, "s"))?.[1] ?? "";
  if (!/\b(?:SVWZ|EREF|KREF|MREF)\+/.test(raw)) return { text: clean(raw), reference: "" };
  return { text: clean(part("SVWZ")), reference: clean(part("EREF")) };
}

/** 32 bits of a text in base 36 (FNV-1a) – tells names apart in an ID, nothing secret. */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}

/** Parses the CSV export of an account statement. */
export function parseBankCsv(text: string): BankParse {
  const table = parseCsv(text);
  const find = (r: string[], k: Field) => column(r.map(fold), H[k]);
  // Some banks write the account and the period above the header line.
  const headerAt = table.slice(0, 30).findIndex((r) => find(r, "day") >= 0 && find(r, "amount") >= 0);
  const header = headerAt >= 0 ? table[headerAt] : (table[0] ?? []);
  const col = Object.fromEntries((Object.keys(H) as Field[]).map((k) => [k, find(header, k)])) as Record<Field, number>;
  const missing = [
    ...(col.day < 0 ? ["Buchungstag"] : []),
    ...(col.amount < 0 ? ["Betrag"] : []),
    ...(col.purpose < 0 && col.name < 0 ? ["Verwendungszweck"] : []),
  ];
  const result: BankParse = { rows: [], skipped: [], from: null, to: null, balance: null, accounts: [], missing };
  if (missing.length) return result;

  const cell = (r: string[], k: Field) => (col[k] >= 0 ? clean(r[col[k]] ?? "") : "");
  const accounts = new Set<string>();
  const rows: Array<BankRow & { balance: number | null }> = [];
  table.slice(headerAt + 1).forEach((r, i) => {
    const line = headerAt + i + 2;
    const day = parseDate(cell(r, "day"));
    const amount = parseAmount(cell(r, "amount"));
    const currency = (cell(r, "currency") || "EUR").toUpperCase();
    const info = cell(r, "info");
    const account = cell(r, "account").replace(/\s/g, "");
    if (account) accounts.add(account.slice(-4));
    if (/vorgemerkt|vormerk|pending/i.test(info)) return result.skipped.push({ line, reason: "pending – comes with a later export" });
    if (!day) return result.skipped.push({ line, reason: `no date (“${cell(r, "day")}”)` });
    if (amount === null) return result.skipped.push({ line, reason: `no amount (“${cell(r, "amount")}”)` });
    if (currency !== "EUR" && currency !== "€") return result.skipped.push({ line, reason: `in ${currency}` });
    if (amount === 0) return result.skipped.push({ line, reason: "amount 0" });
    const purpose = purposeOf(cell(r, "purpose"));
    const reference = cell(r, "reference") || purpose.reference;
    rows.push({
      id: "",
      day,
      type: cell(r, "type").slice(0, 120),
      name: withoutIbans(cell(r, "name")).slice(0, 200),
      amount,
      purpose: withoutIbans(purpose.text).slice(0, 500),
      reference: /^not ?provided$/i.test(reference) ? "" : withoutIbans(reference).slice(0, 200),
      balance: parseAmount(cell(r, "balance")),
    });
  });

  // Oldest first: exports list the newest first, unless their days say otherwise.
  if (rows.length && rows[0].day >= rows[rows.length - 1].day) rows.reverse();
  // The same day, amount and name more than once: numbered from the oldest, so
  // today's file and tomorrow's longer one give the same booking the same ID.
  const times = new Map<string, number>();
  for (const r of rows) {
    const key = `${r.day}:${r.amount}:${hash(nameWords(r.name).join("").slice(0, 20))}`;
    const n = (times.get(key) ?? 0) + 1;
    times.set(key, n);
    r.id = `${key}:${n}`;
  }
  const last = rows[rows.length - 1];
  return {
    ...result,
    rows: rows.map((r) => ({ id: r.id, day: r.day, type: r.type, name: r.name, amount: r.amount, purpose: r.purpose, reference: r.reference })),
    from: rows[0]?.day ?? null,
    to: last?.day ?? null,
    balance: last && last.balance !== null ? { cents: last.balance, day: last.day } : null,
    accounts: [...accounts],
  };
}
