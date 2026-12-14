// Bank statements (round 2026-12-14): reading Sparkasse's CSV export and
// matching its bookings (lib/payments/bank.ts, lib/payments/match.ts).
import { describe, expect, it } from "vitest";
import { decodeStatement, parseBankCsv, withoutIbans } from "@/lib/payments/bank";
import { matchPayment, nameKey, sameName, type MatchClaim, type MatchContext, type MatchPayment } from "@/lib/payments/match";

const CAMT_HEAD =
  '"Auftragskonto";"Buchungstag";"Valutadatum";"Buchungstext";"Verwendungszweck";"Glaeubiger ID";"Mandatsreferenz";"Kundenreferenz (End-to-End)";"Sammlerreferenz";"Lastschrift Ursprungsbetrag";"Auslagenersatz Ruecklastschrift";"Beguenstigter/Zahlungspflichtiger";"Kontonummer/IBAN";"BIC (SWIFT-Code)";"Betrag";"Waehrung";"Info"';
const camt = (day: string, type: string, purpose: string, name: string, amount: string, more: { info?: string; currency?: string; ref?: string } = {}) =>
  `"DE00000000000000001234";"${day}";"${day}";"${type}";"${purpose}";"";"";"${more.ref ?? "NOTPROVIDED"}";"";"";"";"${name}";"DE00111122223333444455";"TESTDEFFXXX";"${amount}";"${more.currency ?? "EUR"}";"${more.info ?? "Umsatz gebucht"}"`;
const file = (...rows: string[]) => [CAMT_HEAD, ...rows].join("\r\n");

describe("parseBankCsv", () => {
  it("reads the CSV-CAMT export, oldest booking first", () => {
    const r = parseBankCsv(
      file(
        camt("12.12.26", "FOLGELASTSCHRIFT", "Rechnung 4711", "Busreisen Muster GmbH", "-1.240,50"),
        camt("10.12.26", "GUTSCHR. UEBERWEISUNG", "Sponsoring  WiSe", "Beispiel AG", "500,00", { ref: "INV-7" })
      )
    );
    expect(r.missing).toEqual([]);
    expect(r.rows.map((x) => [x.day, x.amount, x.name, x.purpose, x.reference])).toEqual([
      ["2026-12-10", 50000, "Beispiel AG", "Sponsoring WiSe", "INV-7"],
      ["2026-12-12", -124050, "Busreisen Muster GmbH", "Rechnung 4711", ""],
    ]);
    expect([r.from, r.to, r.accounts, r.balance]).toEqual(["2026-12-10", "2026-12-12", ["1234"], null]);
  });

  it("leaves out pending bookings, other currencies and zero amounts, and says why", () => {
    const r = parseBankCsv(
      file(
        camt("14.12.26", "ONLINE-UEBERWEISUNG", "x", "A B", "-5,00", { info: "Umsatz vorgemerkt" }),
        camt("13.12.26", "ENTGELTABSCHLUSS", "", "", "0,00"),
        camt("13.12.26", "GUTSCHRIFT", "x", "C D", "5,00", { currency: "CHF" }),
        camt("12.12.26", "GUTSCHRIFT", "x", "E F", "5,00")
      )
    );
    expect(r.rows).toHaveLength(1);
    expect(r.skipped.map((s) => s.line)).toEqual([2, 3, 4]);
    expect(r.skipped[0].reason).toContain("pending");
  });

  it("finds the columns with umlauts, and reads a balance column when there is one", () => {
    const r = parseBankCsv("Konto;Verein\n\nBuchungstag;Verwendungszweck;Begünstigter/Zahlungspflichtiger;Betrag;Währung;Saldo nach Buchung\n11.12.2026;Miete;Haus e.V.;-100,00;EUR;900,00\n01.12.2026;Beitrag;Anna Muster;20,00;EUR;1.000,00\n");
    expect(r.rows.map((x) => x.name)).toEqual(["Anna Muster", "Haus e.V."]);
    expect(r.balance).toEqual({ cents: 90000, day: "2026-12-11" });
  });

  it("takes the text out of an MT940 purpose", () => {
    const r = parseBankCsv('"Auftragskonto";"Buchungstag";"Valutadatum";"Buchungstext";"Verwendungszweck";"Beguenstigter/Zahlungspflichtiger";"Kontonummer";"BLZ";"Betrag";"Waehrung";"Info"\n"1234";"11.12";"11.12.26";"LASTSCHRIFT";"EREF+R-77 MREF+M1 CRED+DE1 SVWZ+Druckerei Flyer";"Druck GmbH";"1";"2";"-30,00";"EUR";""\n"1234";"11.12.26";"11.12.26";"LASTSCHRIFT";"EREF+R-77 MREF+M1 CRED+DE1 SVWZ+Druckerei Flyer";"Druck GmbH";"1";"2";"-30,00";"EUR";""');
    expect(r.skipped[0].reason).toContain("no date");
    expect(r.rows[0]).toMatchObject({ purpose: "Druckerei Flyer", reference: "R-77" });
  });

  it("gives a booking the same ID in every export that has it", () => {
    const a = camt("11.12.26", "GUTSCHRIFT", "first", "Anna Müller", "15,00");
    const b = camt("11.12.26", "GUTSCHRIFT", "second", "Anna Müller", "15,00");
    const other = camt("11.12.26", "GUTSCHRIFT", "x", "Ben Beispiel", "15,00");
    // Today's export, and tomorrow's: newest first, one more of the same amount and name.
    const first = parseBankCsv(file(other, a)).rows;
    const later = parseBankCsv(file(camt("12.12.26", "GUTSCHRIFT", "y", "C D", "1,00"), b, other, a)).rows;
    const idOf = (rows: typeof later, purpose: string) => rows.find((r) => r.purpose === purpose)!.id;
    expect(idOf(later, "first")).toBe(idOf(first, "first"));
    expect(idOf(later, "x")).toBe(idOf(first, "x"));
    expect(new Set(later.map((r) => r.id)).size).toBe(4);
    expect(later.every((r) => r.id.length <= 60)).toBe(true);
  });

  it("says which columns a wrong file lacks", () => {
    expect(parseBankCsv("Date,Name,Gross\n1,2,3").missing).toEqual(["Buchungstag", "Betrag", "Verwendungszweck"]);
    expect(parseBankCsv("").rows).toEqual([]);
  });

  it("never hands on an IBAN", () => {
    const r = parseBankCsv(file(camt("11.12.26", "GUTSCHRIFT", "Von DE89 3704 0044 0532 0130 00 Beitrag", "Anna Muster", "15,00")));
    expect(JSON.stringify(r.rows)).not.toMatch(/0044|4444/);
    expect(r.rows[0].purpose).toBe("Von (IBAN) Beitrag");
    expect(withoutIbans("MESA-7K2QF Trip 2026 to Salzburg")).toBe("MESA-7K2QF Trip 2026 to Salzburg");
  });

  it("reads Windows-1252 files as well as UTF-8", () => {
    expect(decodeStatement(new Uint8Array([0x4d, 0xfc, 0x6c, 0x6c, 0x65, 0x72]))).toBe("Müller");
    expect(decodeStatement(new TextEncoder().encode("Müller"))).toBe("Müller");
  });
});

describe("matching bank payments", () => {
  const claim = (over: Partial<MatchClaim> = {}): MatchClaim => ({ ids: ["c1"], name: "Anna Müller", email: "anna@example.org", what: "Rewe", cents: 2350, paidOn: "2026-12-10", method: "bank", ...over });
  const ctx = (over: Partial<MatchContext> = {}): MatchContext => ({
    links: [],
    orders: [],
    history: new Map(),
    ticketCategoryId: "tickets",
    categories: new Map([
      ["expense:Bank and payment fees", "fees"],
      ["income:Interest", "interest"],
      ["income:Membership fees", "members"],
    ]),
    ...over,
  });
  const pay = (over: Partial<MatchPayment>): MatchPayment => ({ source: "bank", name: "", gross: 1000, day: "2026-12-11", type: "GUTSCHR. UEBERWEISUNG", subject: "", note: "", invoice: "", email: "", ...over });

  it("compares names whatever their order, umlauts and middle names", () => {
    expect(sameName("Anna Müller", "MUELLER, ANNA MARIA")).toBe(true);
    expect(sameName("Anna", "Anna Müller")).toBe(false);
    expect(nameKey("Müller, Anna")).toBe(nameKey("anna mueller"));
  });

  it("sets aside what came from PayPal, and asks about cash and PayPal debits", () => {
    expect(matchPayment(pay({ name: "PayPal Europe S.a.r.l." }), ctx())).toMatchObject({ kind: "transfer" });
    expect(matchPayment(pay({ name: "PayPal Europe S.a.r.l.", gross: -500, type: "FOLGELASTSCHRIFT" }), ctx())).toMatchObject({ kind: "aside" });
    expect(matchPayment(pay({ gross: 20000, type: "BARGELDEINZAHLUNG" }), ctx())).toMatchObject({ kind: "aside", reason: "Cash paid into the account" });
    // PayPal's words for its own lines ("Abbuchung") are ordinary types at the bank.
    expect(matchPayment(pay({ gross: -500, type: "ABBUCHUNG", name: "Druck GmbH" }), ctx())).toEqual({ kind: "none" });
  });

  it("recognises the payout of a claim once", () => {
    const c = ctx({ claims: [claim()] });
    const p = pay({ gross: -2350, name: "Anna Maria Mueller", type: "ONLINE-UEBERWEISUNG" });
    expect(matchPayment(p, c)).toMatchObject({ kind: "claim", claimId: "c1" });
    expect(matchPayment(p, c)).toEqual({ kind: "none" });
  });

  it("recognises one transfer for all of a person's claims in a batch", () => {
    const c = ctx({ claims: [claim({ ids: ["c1", "c2"], what: "2 claims", cents: 4000 }), claim(), claim({ ids: ["c2"], cents: 1650 })] });
    expect(matchPayment(pay({ gross: -4000, name: "Anna Müller" }), c)).toMatchObject({ kind: "claim", claimId: "c1", reason: "Reimbursement of Anna Müller (2 claims)" });
    expect(c.claims).toEqual([]);
  });

  it("only asks when the claim is not marked paid, the name differs or a batch fits", () => {
    const p = pay({ gross: -2350, name: "Anna Müller" });
    expect(matchPayment(p, ctx({ claims: [claim({ paidOn: null })] }))).toMatchObject({ kind: "aside", hint: expect.stringContaining("mark that claim as paid") });
    expect(matchPayment({ ...p, name: "Firma X" }, ctx({ claims: [claim()] }))).toMatchObject({ kind: "aside", hint: expect.stringContaining("Same amount") });
    expect(matchPayment({ ...p, name: "" }, ctx({ batches: [{ source: "bank", cents: 2350, paidOn: "2026-12-10", claims: 3 }] }))).toMatchObject({ kind: "aside", reason: "Payout of 3 claims" });
    expect(matchPayment(p, ctx({ claims: [claim({ paidOn: "2026-10-01" })] }))).toEqual({ kind: "none" });
    expect(matchPayment(p, ctx({ claims: [claim({ method: "paypal" })] }))).toEqual({ kind: "none" });
  });

  it("does not count PayPal payouts of claims twice either", () => {
    const p = pay({ source: "paypal", gross: -2350, name: "", email: "ANNA@example.org", type: "Mass payment" });
    expect(matchPayment(p, ctx({ claims: [claim({ method: "paypal" })] }))).toMatchObject({ kind: "claim" });
  });

  it("points at a line written into the ledger by hand, once", () => {
    const c = ctx({ entries: [{ id: "e1", source: "bank", cents: -12000, day: "2026-12-08", description: "Bus to Salzburg" }] });
    const p = pay({ gross: -12000, name: "Bus GmbH" });
    expect(matchPayment(p, c)).toMatchObject({ kind: "aside", reason: "Already in the ledger: Bus to Salzburg" });
    expect(matchPayment(p, c)).toEqual({ kind: "none" });
  });

  it("does not book a pretix order twice", () => {
    const orders = [{ code: "ABC12", slug: "trip", total: 1000, eventId: "ev", eventTitle: "Trip", booked: true }];
    expect(matchPayment(pay({ subject: "TRIP-ABC12" }), ctx({ orders }))).toMatchObject({ kind: "aside" });
    expect(matchPayment(pay({ subject: "TRIP-ABC12" }), ctx({ orders: [{ ...orders[0], booked: false }] }))).toMatchObject({ kind: "pretix" });
  });

  it("suggests categories for the bank's charges, fees by word and earlier payments by name", () => {
    expect(matchPayment(pay({ gross: -890, type: "ENTGELTABSCHLUSS" }), ctx())).toMatchObject({ kind: "suggestion", categoryId: "fees" });
    expect(matchPayment(pay({ gross: -890, type: "ONLINE-UEBERWEISUNG", subject: "Gebühr Stellplatz" }), ctx())).toEqual({ kind: "none" });
    expect(matchPayment(pay({ subject: "Mitgliedsbeitrag 2026" }), ctx())).toMatchObject({ kind: "suggestion", categoryId: "members" });
    const nameHistory = new Map([[`in:${nameKey("Beispiel AG Sponsoring")}`, "sponsoring"]]);
    expect(matchPayment(pay({ name: "BEISPIEL AG SPONSORING" }), ctx({ nameHistory }))).toMatchObject({ kind: "suggestion", categoryId: "sponsoring" });
    expect(matchPayment(pay({ name: "BEISPIEL AG SPONSORING", gross: -5 }), ctx({ nameHistory }))).toEqual({ kind: "none" });
  });
});
