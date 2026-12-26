import type { Metadata } from "next";
import QRCode from "qrcode";
import { TriangleAlert } from "lucide-react";
import { appBaseUrl } from "@/lib/env";
import { EXPENSE_KIND_LABELS, ruleText } from "@/lib/reimbursement";
import { EVENT_TYPE_LABELS } from "@/lib/labels";
import { rulesInForce } from "@/lib/academy/rules";
import { ACADEMY_CONFIG, HELP_IN_APP } from "@/lib/academy/config";
import { PrintButton } from "@/components/academy/client";
import { PrintStyles, ToFillIn } from "@/components/academy/ui";
import { BrandMark } from "@/components/BrandMark";

export const metadata: Metadata = { title: "Quick Reference – MESA Academy" };

function Sheet({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`sheet-${n}`} className={`print-avoid rounded-3xl border border-gray-200 bg-white p-5 shadow-card print:rounded-none print:border-0 print:p-0 print:shadow-none sm:p-8 ${n > 1 ? "print-break" : ""}`} data-testid={`guide-page-${n}`}>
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
          <p className="mt-1 text-[15px] text-gray-500">Three pages to keep. Print it, or “Save as PDF” in the print dialog.</p>
        </div>
        <PrintButton label="Print or save as PDF" />
      </div>
      {local && (
        <p className="flex gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900" role="status">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          The QR code points to a local development address ({base}). Print the guide from the live MESA so it points to the right place.
        </p>
      )}

      <Sheet n={1} title="Getting started">
        <div className="flex items-center gap-3 md:col-span-2 print:col-span-2">
          <BrandMark tone="dark" />
          <p className="text-sm text-gray-600">Your mission. Your team. Your MESA.</p>
        </div>
        <Box title="🔑 Signing in">
          <ol>
            <li>
              Open <b>{base.replace(/^https?:\/\//, "")}</b> → <b>Sign in with Google</b> with your <b>@esnmesa.org</b> account.
            </li>
            <li>First time: accept the <b>Confidentiality</b> rules, then choose how visible your thank-you notes are (changeable under your initials → Profile &amp; visibility), and where to start: the Academy or the app.</li>
            <li>Phone: add a shortcut to your home screen.</li>
          </ol>
        </Box>
        <Box title="🏕️ Home – your basecamp">
          <ul>
            <li>
              <b>Three figures</b>: your to-dos, open volunteer slots, your upcoming events.
            </li>
            <li>
              <b>Your priorities</b>: what needs you, most urgent first. Empty = you’re up to date.
            </li>
            <li>
              <b>Help wanted</b>: open slots anyone can claim. <b>Coming up in MESA</b>: the next weeks.
            </li>
          </ul>
        </Box>
        <Box title="🔔 Tasks and news">
          <ul>
            <li>
              No inbox in MESA. News comes as: <b>Your priorities</b> on Home, <b>badges</b> in the navigation (Volunteer, Sugar), and <b>Google Chat</b> – your event’s Chat space and direct messages from MESA.
            </li>
            <li>Turn on Google Chat notifications on your phone.</li>
            <li>
              <b>Calendar</b>: also shows how your events get into your own calendar.
            </li>
          </ul>
        </Box>
        <Box title="🧭 Finding events">
          <ul>
            <li>
              <b>Calendar</b>: Everything · ESN events · Internal · Mine; Month or List.
            </li>
            <li>
              <b>Event page</b>: date, place, capacity, price, status; <b>Team</b> (OC and helpers); <b>Open the event’s Chat space</b>.
            </li>
            <li>
              <b>My events</b>: everything you’re OC or helper of, with your next step.
            </li>
          </ul>
        </Box>
        <Box title="📱 Phone or laptop?" wide>
          Both work. On a phone the bottom bar has <b>Home, My events, Calendar, Sugar</b>; <b>Menu</b> opens every other page. On a laptop everything is in the top bar; your team pages are under <b>Team</b>.
        </Box>
      </Sheet>

      <Sheet n={2} title="Everyday MESA">
        <Box title="🙋 Volunteering – three ways">
          <ol>
            <li>
              <b>Monthly form</b> (Volunteer → ESN events): how keen you are to be OC or helper per event, how many events you can do. <b>You submit once</b> – then it’s locked.
            </li>
            <li>
              <b>Office hours &amp; Stammtisch</b>: <b>Help</b> on a free date. Drop out up to 48 h before.
            </li>
            <li>
              <b>Trips &amp; big events</b>: <b>I’d like to help</b> – the Events team picks.
            </li>
          </ol>
          <p className="mt-1.5">
            Missed the form? Claim an <b>open slot</b> on the event page (Home → Help wanted).
          </p>
        </Box>
        <Box title="🤝 Your event team">
          <ul>
            <li>
              <b>OC</b> owns the event: description, attendance list, hand-in. <b>Helper</b> helps on the day.
            </li>
            <li>
              The <b>Chat space</b> opens when the month’s roster is confirmed – questions go there.
            </li>
            <li>
              <b>Status</b> on the event’s Overview: Before · On the day · After.
            </li>
            <li>
              Can’t make it? <b>Drop out</b> on the event page, early. No health details needed.
            </li>
          </ul>
        </Box>
        <Box title="🧾 Getting your money back" wide>
          <ol>
            <li>
              <b>Keep the paper receipt (Beleg).</b> No photos – Finance needs the original.
            </li>
            <li>
              Register it: event → <b>Hand-in → Receipts</b>. Not for an event: <b>Expenses → Expense not for an event</b>. Add your <b>payout details</b> once.
            </li>
            <li>
              Hand the paper receipt to Finance: {ACADEMY_CONFIG.receiptDropOff ? <b>{ACADEMY_CONFIG.receiptDropOff}</b> : <ToFillIn what="where receipts are handed in" />}
            </li>
            <li>
              Follow it on <b>Expenses</b>: Registered → Paper receipt received → Checked → Paid (monthly payouts).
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
      </Sheet>

      <Sheet n={3} title="Community and support">
        <Box title="💜 Sugar – say thank you">
          <ul>
            <li>
              <b>Sugar → Thank someone</b>: to a member or a whole team; public or private, signed or anonymous, with a drawing if you like.
            </li>
            <li>Be specific: what they did, and what difference it made.</li>
            <li>Anonymous public notes wait for the recipient’s OK.</li>
          </ul>
        </Box>
        <Box title="💡 Ideas – shape next month">
          <ul>
            <li>
              <b>Ideas → Propose an idea</b>: what is it, why would internationals love it, rough costs?
            </li>
            <li>You become the OC by default; you can run it with up to five people.</li>
            <li>
              Stuck? <b>Get inspired</b>: earlier events to propose again.
            </li>
          </ul>
        </Box>
        <Box title="🆘 Where to find help" wide>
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
        <Box title="✅ Useful reminders">
          <ul>
            <li>Answer the volunteer form every month – before its deadline.</li>
            <li>Keep every paper receipt; hand it in soon.</li>
            <li>Drop out early – an open slot a week ahead is easy to fill.</li>
            <li>Check Your priorities once a week.</li>
            <li>Something confusing in the app? Press Feedback.</li>
          </ul>
        </Box>
        <Box title="🎓 MESA Academy – anytime">
          <div className="flex items-center gap-4">
            <div className="h-28 w-28 shrink-0 rounded-lg bg-white p-1.5 ring-1 ring-gray-200 [&_svg]:h-full [&_svg]:w-full" role="img" aria-label={`QR code for ${academyUrl}`} dangerouslySetInnerHTML={{ __html: qr }} data-testid="guide-qr" />
            <p>
              The five missions, the role paths and the glossary, at your own pace:
              <br />
              <b className="break-all">{academyUrl.replace(/^https?:\/\//, "")}</b>
            </p>
          </div>
        </Box>
      </Sheet>
    </div>
  );
}
