// Product discovery for MESA Academy: signs in as each demo persona (the
// staging demo data, `npm run seed:staging` – fictional people only) and
// records every member page's visible text and links, so the Academy's
// instructions name what the app really shows.
// Against a running dev server on the local stack:
//   npm run dev:local -- -p 3111
//   node scripts/academy-crawl.mjs [base URL] [out dir, default <tmp>/academy-crawl]
// Read-only: it opens pages and never clicks a button.
import { createHmac } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const base = (process.argv[2] || "http://localhost:3111").replace(/\/+$/, "");
const OUT = process.argv[3] || join(tmpdir(), "academy-crawl");
const SUPABASE_URL = process.env.SUPABASE_URL || "http://127.0.0.1:54421";
// The fixed demo keys of every local Supabase stack (tests/helpers/local.ts).
const ANON =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SERVICE =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DOMAIN = "esnmesa.org";
// lib/staging/password.ts – derived from the (local, public) service key.
const demoPassword = (email) => createHmac("sha256", SERVICE).update(`mesa-staging-demo-password:v1:${email.toLowerCase()}`).digest("base64url");
const demoEmail = (handle) => `${handle}.demo@${DOMAIN}`;

export const PEOPLE = {
  member: "hannah.becker",
  oc: "chloe.dubois",
  helper: "kwame.mensah",
  events: "amara.okafor",
  comms: "sofia.marino",
  finance: "priya.raman",
  treasurer: "mateo.alvarez",
  hr: "ines.kraft",
  board: "elif.yildiz",
  admin: "nadia.haddad",
};

export async function sessionFor(handle) {
  const email = demoEmail(handle);
  const client = createClient(SUPABASE_URL, ANON, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password: demoPassword(email) });
  if (error) throw new Error(`${email}: ${error.message}`);
  return data.session;
}

export function sessionCookies(session, baseURL) {
  const name = `sb-${new URL(SUPABASE_URL).hostname.split(".")[0]}-auth-token`;
  const value = "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url");
  const CHUNK = 3180;
  const parts = value.length <= CHUNK ? [{ name, value }] : Array.from({ length: Math.ceil(value.length / CHUNK) }, (_, i) => ({ name: `${name}.${i}`, value: value.slice(i * CHUNK, (i + 1) * CHUNK) }));
  return parts.map((p) => ({ ...p, url: baseURL, sameSite: "Lax" }));
}

const PLAN = {
  member: ["/", "/me", "/me/reimbursements", "/me/payout", "/volunteer", "/volunteer/duties", "/volunteer/big", "/ideas", "/calendar", "/sugar", "/sugar/new", "/profile", "/feedback"],
  oc: ["/", "/me", "/me/reimbursements", "@first-event"],
  helper: ["/", "/me", "@first-event"],
  events: ["/", "/team/events"],
  comms: ["/team/comms"],
  finance: ["/team/finance", "/team/finance/claims"],
  treasurer: ["/team/finance/policies"],
  hr: ["/team/internal", "/admin/sugar"],
  board: ["/team/shared"],
  admin: ["/admin"],
};

async function dump(page, who, path) {
  const res = await page.goto(base + path, { waitUntil: "networkidle" }).catch((e) => ({ status: () => String(e) }));
  const data = await page.evaluate(() => {
    const main = document.querySelector("main") || document.body;
    const nav = [...document.querySelectorAll("nav")].map((n) => n.innerText.replace(/\s+/g, " ").trim());
    const links = [...main.querySelectorAll("a[href]")].map((a) => `${a.innerText.replace(/\s+/g, " ").trim()} -> ${a.getAttribute("href")}`);
    const buttons = [...main.querySelectorAll("button")].map((b) => b.innerText.replace(/\s+/g, " ").trim() || b.getAttribute("aria-label")).filter(Boolean);
    return { url: location.pathname + location.search, title: document.title, nav, text: main.innerText, links, buttons };
  });
  const file = join(OUT, `${who}${path.replace(/[^a-z0-9]+/gi, "_")}.txt`);
  writeFileSync(file, [`# ${who} ${path} -> ${data.url} (${res?.status?.()}) ${data.title}`, `## nav`, ...data.nav, `## text`, data.text, `## links`, ...data.links, `## buttons`, ...data.buttons].join("\n"));
  return data;
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  for (const [who, paths] of Object.entries(PLAN)) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addCookies(sessionCookies(await sessionFor(PEOPLE[who]), base));
    const page = await context.newPage();
    let me = null;
    for (const p of paths) {
      if (p === "@first-event") {
        const href = me?.links.map((l) => l.split(" -> ")[1]).find((h) => /^\/events\/[0-9a-f-]{36}/.test(h));
        if (href) {
          const id = href.match(/\/events\/([0-9a-f-]{36})/)[1];
          for (const tab of ["", "/description", "/attendance", "/hand-in"]) await dump(page, who, `/events/${id}${tab}`);
        }
        continue;
      }
      const d = await dump(page, who, p);
      if (p === "/me") me = d;
      console.log(who, p, "->", d.url);
    }
    await context.close();
  }
  await browser.close();
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
