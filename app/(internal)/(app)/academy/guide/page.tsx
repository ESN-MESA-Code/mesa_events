import type { Metadata } from "next";
import Link from "@/components/Link";
import QRCode from "qrcode";
import { TriangleAlert } from "lucide-react";
import { appBaseUrl } from "@/lib/env";
import { EXPENSE_KIND_LABELS, ruleText } from "@/lib/reimbursement";
import { EVENT_TYPE_LABELS } from "@/lib/labels";
import { rulesInForce } from "@/lib/academy/rules";
import { ACADEMY_CONFIG, HELP_IN_APP } from "@/lib/academy/config";
import { LOOKUP } from "@/lib/academy/quickReference";
import { WHO, YOUR_EVENT, YOUR_EVENT_QUESTIONS } from "@/lib/academy/yourEvent";
import { cn } from "@/lib/utils";
import { PrintButton } from "@/components/academy/client";
import { PrintStyles, Questions, Rich, ToFillIn } from "@/components/academy/ui";

export const metadata: Metadata = { title: "Quick Reference – MESA Academy" };

function Sheet({ n, id, title, children }: { n: number; id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`sheet-${n}`} className={`scroll-mt-4 print-avoid rounded-3xl border border-gray-200 bg-white p-5 shadow-card print:rounded-none print:border-0 print:p-0 print:shadow-none sm:p-8 ${n > 1 ? "print-break" : ""}`} data-testid={`guide-page-${n}`}>
      <div className="flex items-center justify-between gap-3 border-b-2 border-esn pb-3">
        <h2 id={`sheet-${n}`} className="text-xl font-extrabold tracking-tight text-esn sm:text-2xl">
          {title}
        </h2>
        <span className="text-xs font-semibold text-gray-500">MESA Quick Reference · {n}/3</span>
      </div>
      <div className="mt-5 grid gap-x-8 gap-y-5 md:grid-cols-2 print:grid-cols-2">{children}</div>
    </section>
  );
}

function Box({ title, children, wide }: { title: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={`print-avoid min-w-0 ${wide ? "md:col-span-2 print:col-span-2" : ""}`}>
      <h3 className="text-[15px] font-bold text-gray-900">{title}</h3>
      <div className="mt-1.5 text-sm leading-relaxed text-gray-700 [&_b]:font-semibold [&_b]:text-gray-900 [&_li]:mt-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5">{children}</div>
    </div>
  );
}

const TYPES = ["standard", "special", "day_trip", "weekend_trip"] as const;
/** ruleText says "OC: 100 %, max € 16.00"; the table's columns already name the role. */
const rate = (r: Parameters<typeof ruleText>[0], role: "oc" | "helper") => ruleText(r, role).replace(/^(OC|Helper):\s*/, "");

export default async function GuidePage() {
  const base = appBaseUrl();
  const academyUrl = `${base}/academy`;
  const local = /^https?:\/\/(localhost|127\.|\[::1\])/.test(base);
  const qr = await QRCode.toString(academyUrl, { type: "svg", margin: 0, color: { dark: "#303783", light: "#ffffff" } });
  const { rules, source } = await rulesInForce();
  // A compact table: per event type, the ticket/allowance rules that matter most to members.
  const rows = TYPES.flatMap((t) => rules.filter((r) => r.event_type === t).map((r) => ({ type: EVENT_TYPE_LABELS[t], kind: EXPENSE_KIND_LABELS[r.expense_kind], oc: rate(r, "oc"), helper: rate(r, "helper"), note: r.condition_note })));
  const anyType = rules.filter((r) => r.event_type === "any");
  return (
    <div className="mx-auto max-w-4xl space-y-6 print:max-w-none print:space-y-0">
      <PrintStyles />
      <div className="flex flex-wrap items-end gap-3" data-no-print>
        <div className="mr-auto">
          <h1 className="text-[1.75rem] font-bold tracking-tight text-gray-900">MESA Quick Reference</h1>
          <p className="mt-1 text-[15px] text-gray-500">Three pages to look things up, on your phone or on paper.</p>
        </div>
        <PrintButton label="Print or save as PDF" />
      </div>
      <nav aria-label="On this page" className="flex flex-wrap gap-2" data-no-print>
        {[
          ["find", "Where do I…?"],
          ["your-event", "When you have an event"],
          ["money", "Your money back"],
        ].map(([id, label]) => (
          <a key={id} href={`#${id}`} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-esn hover:bg-esn/[0.06]">
            {label}
          </a>
        ))}
      </nav>
      {local && (
        <p className="flex gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900" role="status">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          The QR code points to a local development address ({base}). Print the guide from the live MESA so it points to the right place.
        </p>
      )}

      <Sheet n={1} id="find" title="Where do I…?">
        {LOOKUP.map((g) => (
          <Box key={g.title} title={g.title} wide>
            <dl className="divide-y divide-gray-100">
              {g.rows.map((r) => (
                <div key={r.want} className="grid gap-x-4 py-1.5 sm:grid-cols-[17rem_minmax(0,1fr)] print:grid-cols-[17rem_minmax(0,1fr)] print:py-1">
                  <dt className="text-gray-600">{r.want}</dt>
                  <dd>
                    {r.href ? (
                      <Link href={r.href} className="text-esn [&_strong]:text-inherit underline decoration-esn/30 underline-offset-2 hover:decoration-esn print:text-gray-900 print:no-underline">
                        <Rich text={r.where} />
                      </Link>
                    ) : (
                      <Rich text={r.where} />
                    )}
                    {r.note && <span className="text-gray-500"> · {r.note}</span>}
                  </dd>
                </div>
              ))}
            </dl>
          </Box>
        ))}
        <Box title="Where to find help" wide>
          <ul>
            {HELP_IN_APP.map((h) => (
              <li key={h.what}>
                <b>{h.what}</b> → {h.where}
              </li>
            ))}
            {ACADEMY_CONFIG.contacts.map((c) => (
              <li key={c.topic}>
                <b>{c.topic}</b> → {c.who ?? <ToFillIn what="who" />}
                {": "}
                {c.how ?? <ToFillIn what="how to reach them" />}
              </li>
            ))}
          </ul>
        </Box>
      </Sheet>

      <Sheet n={2} id="your-event" title="When you have an event">
        {YOUR_EVENT.map((st) => (
          <Box key={st.id} title={st.title} wide>
            <ul className="!list-none !pl-0">
              {st.items.map((i) => (
                <li key={i.text} className="grid grid-cols-[4.75rem_minmax(0,1fr)] gap-x-2">
                  <span className={cn("mt-0.5 h-fit w-fit rounded-md px-1.5 py-px text-xs font-semibold", i.who === "oc" ? "bg-esn text-white print:bg-white print:text-esn print:ring-1 print:ring-esn" : i.who === "helper" ? "bg-success-soft text-emerald-900" : "bg-gray-100 text-gray-700")}>{WHO[i.who]}</span>
                  <Rich text={i.text} />
                </li>
              ))}
            </ul>
          </Box>
        ))}
      </Sheet>

      <Sheet n={3} id="money" title="Your money back">
        <Box title="In four steps" wide>
          <ol>
            <li>
              <b>Keep the paper receipt.</b> A photo isn&apos;t enough.
            </li>
            <li>
              Register it on the event&apos;s <b>Hand-in</b> page. Not for an event: <b>Expenses → Expense not for an event</b>. Add your <b>Payout details</b> once.
            </li>
            <li>The paper: {ACADEMY_CONFIG.receiptDropOff ? <b>{ACADEMY_CONFIG.receiptDropOff}</b> : <ToFillIn what="where receipts are handed in" />}.</li>
            <li>
              <b>Expenses</b> shows where it stands. Payouts are monthly.
            </li>
          </ol>
          <p className="mt-2 text-xs text-gray-500">What MESA pays back (rules {source}; Finance confirms each amount):</p>
          <div tabIndex={0} role="region" aria-label="What MESA pays back" className="relative mt-1 overflow-x-auto focus-visible:outline-2 focus-visible:outline-ring">
            <table className="w-full min-w-[32rem] text-left text-xs">
              <thead>
                <tr className="border-b border-gray-300 text-gray-500">
                  <th scope="col" className="py-1 pr-2 font-semibold">Event type</th>
                  <th scope="col" className="py-1 pr-2 font-semibold">Expense</th>
                  <th scope="col" className="py-1 pr-2 font-semibold">OC</th>
                  <th scope="col" className="py-1 pr-2 font-semibold">Helper</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-b border-gray-100 align-top">
                    <td className="py-1 pr-2 text-gray-900">{r.type}</td>
                    <td className="py-1 pr-2">
                      {r.kind}
                      {r.note && <span className="block text-gray-500">{r.note}</span>}
                    </td>
                    <td className="py-1 pr-2 tabular-nums">{r.oc}</td>
                    <td className="py-1 pr-2 tabular-nums">{r.helper}</td>
                  </tr>
                ))}
                {anyType.map((r, i) => (
                  <tr key={`any-${i}`} className="align-top">
                    <td className="py-1 pr-2 text-gray-900">Any</td>
                    <td className="py-1 pr-2">{EXPENSE_KIND_LABELS[r.expense_kind]}</td>
                    <td className="py-1 pr-2 tabular-nums">{rate(r, "oc")}</td>
                    <td className="py-1 pr-2 tabular-nums">{rate(r, "helper")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Box>
        <Box title="MESA Academy">
          <div className="flex items-center gap-4">
            <div className="h-28 w-28 shrink-0 rounded-lg bg-white p-1.5 ring-1 ring-gray-200 [&_svg]:h-full [&_svg]:w-full" role="img" aria-label={`QR code for ${academyUrl}`} dangerouslySetInnerHTML={{ __html: qr }} data-testid="guide-qr" />
            <p>
              The big picture, the missions and the glossary:
              <br />
              <b className="break-all">{academyUrl.replace(/^https?:\/\//, "")}</b>
            </p>
          </div>
        </Box>
      </Sheet>

      <section aria-labelledby="questions-title" data-no-print>
        <h2 id="questions-title" className="text-lg font-bold text-gray-900">
          Something about your event not as described?
        </h2>
        <Questions items={YOUR_EVENT_QUESTIONS} />
      </section>
    </div>
  );
}
