#!/usr/bin/env node
// Load test of the public attendance form (rollout 2026-12-22): as at a
// welcome event, many people sign in within minutes – everyone opens the
// list (get_public_event) and signs in (sign_in), which also bumps the
// event's answer counts, a few hot rows ("University: LMU") every sign-in
// shares. Both calls go from the browser to Supabase, so this calls them the
// same way, with the anon key; --app adds the form page itself (the app
// server). Reports latency (p50 / p95 / max) and errors per call.
//
// Never production: only the local stack, or the project `supabase link`
// points at (supabase/.temp/project-ref – staging), and never the ref in
// PRODUCTION_SUPABASE_PROJECT_REF.
//
//   npm run load:attendance                       # local: makes an open list, 300 sign-ins in 5 min
//   npm run load:attendance -- --count 600 --minutes 3 --concurrency 60
//   SUPABASE_URL=https://<staging-ref>.supabase.co SUPABASE_ANON_KEY=… \
//     npm run load:attendance -- --token <public token of an open list on staging> --app https://<staging app>
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { LOCAL_ENV } from "./local-supabase.mjs";

// What the form sends (lib/legal.ts): the versions the participant was shown.
const legal = JSON.parse(fs.readFileSync(new URL("../legal/details.json", import.meta.url), "utf8"));

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1]?.startsWith("--") || all[i + 1] === undefined ? "true" : all[i + 1]]] : acc), [])
);
const count = Number(args.count ?? 300);
const minutes = Number(args.minutes ?? 5);
const concurrency = Number(args.concurrency ?? 40);
const url = (process.env.SUPABASE_URL ?? LOCAL_ENV.NEXT_PUBLIC_SUPABASE_URL).replace(/\/+$/, "");
const anon = process.env.SUPABASE_ANON_KEY ?? LOCAL_ENV.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url);

// ── The guard ─────────────────────────────────────────────────────────────
if (!local) {
  const host = new URL(url).hostname;
  const ref = host.split(".")[0];
  const linked = fs.existsSync("supabase/.temp/project-ref") ? fs.readFileSync("supabase/.temp/project-ref", "utf8").trim() : "";
  if (!host.endsWith(".supabase.co") || ref !== linked) {
    console.error(`Refused: ${host} is neither the local stack nor the linked (staging) project ${linked || "(none linked)"}.`);
    process.exit(2);
  }
  if (process.env.PRODUCTION_SUPABASE_PROJECT_REF && ref === process.env.PRODUCTION_SUPABASE_PROJECT_REF) {
    console.error("Refused: that is the production project.");
    process.exit(2);
  }
}

// ── The list ──────────────────────────────────────────────────────────────
let token = args.token;
let cleanup = async () => {};
if (!token) {
  if (!local) {
    console.error("Give --token: the public token of an open attendance list on staging.");
    process.exit(2);
  }
  const admin = createClient(url, LOCAL_ENV.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data: ev, error } = await admin
    .from("events")
    .insert({ title: `Load test ${new Date().toISOString().slice(0, 16)}`, type: "standard", status: "confirmed", starts_at: new Date(Date.now() - 30 * 60_000).toISOString(), helpers_needed: 0, location: "Load test", created_by: "load-test" })
    .select("id")
    .single();
  if (error) throw new Error(`event: ${error.message}`);
  const { data: list } = await admin.from("attendance_lists").select("public_token").eq("event_id", ev.id).single();
  token = list.public_token;
  cleanup = async () => {
    await admin.from("events").delete().eq("id", ev.id);
  };
  console.log(`Made an open list for the test (event ${ev.id}); it is deleted afterwards.`);
}

// ── One participant ───────────────────────────────────────────────────────
const NATIONS = ["IT", "ES", "FR", "DE", "PL", "PT", "NL", "TR", "US", "BR"];
const UNIS = ["LMU", "LMU", "LMU", "TUM", "Other"];
const PROGS = ["Erasmus+", "Erasmus+", "LMUexchange", "Full-time degree", "Other"];
const timings = { page: [], open: [], sign: [] };
const errors = {};
const headers = { apikey: anon, Authorization: `Bearer ${anon}`, "Content-Type": "application/json" };

async function timed(kind, fn) {
  const t = performance.now();
  try {
    const res = await fn();
    timings[kind].push(performance.now() - t);
    if (!res.ok) {
      const text = await res.text();
      let message = text.slice(0, 120);
      try {
        const j = JSON.parse(text);
        message = `${j.code ?? ""} ${j.message ?? ""}`.trim();
      } catch {}
      const key = `${kind} ${res.status} ${message}`;
      errors[key] = (errors[key] ?? 0) + 1;
      return null;
    }
    return res;
  } catch (e) {
    const key = `${kind} ${e.cause?.code ?? e.message}`;
    errors[key] = (errors[key] ?? 0) + 1;
    return null;
  }
}

async function participant(i) {
  if (args.app) await timed("page", () => fetch(`${args.app.replace(/\/+$/, "")}/event/${token}`));
  const opened = await timed("open", () => fetch(`${url}/rest/v1/rpc/get_public_event`, { method: "POST", headers, body: JSON.stringify({ token }) }));
  const body = opened ? await opened.json() : null;
  const event = Array.isArray(body) ? body[0] : body;
  if (!event?.id) {
    errors["open: no event in the answer"] = (errors["open: no event in the answer"] ?? 0) + 1;
    return;
  }
  await timed("sign", () =>
    fetch(`${url}/rest/v1/rpc/sign_in`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        event: event.id,
        first_name: `Load${i}`,
        last_name: "Test",
        notice_version: legal.notice_version_without_key,
        terms_version: legal.terms_version,
        nationality: NATIONS[i % NATIONS.length],
        university: UNIS[i % UNIS.length],
        exchange_program: PROGS[i % PROGS.length],
        esn_card: i % 2 === 0,
      }),
    })
  );
}

// ── Arrivals: spread over the minutes, at most `concurrency` at once ─────
const started = performance.now();
const gap = (minutes * 60_000) / count;
let running = 0;
let next = 0;
await new Promise((resolve) => {
  const tick = () => {
    while (next < count && running < concurrency && performance.now() - started >= next * gap) {
      const i = next++;
      running++;
      participant(i).finally(() => {
        running--;
        if (next >= count && running === 0) resolve();
      });
    }
    if (next < count) setTimeout(tick, Math.max(1, Math.min(gap, 50)));
  };
  tick();
});
const seconds = (performance.now() - started) / 1000;

const stats = (xs) => {
  if (!xs.length) return "–";
  const s = [...xs].sort((a, b) => a - b);
  const p = (q) => Math.round(s[Math.min(s.length - 1, Math.floor(q * s.length))]);
  return `n=${s.length}  p50 ${p(0.5)} ms  p95 ${p(0.95)} ms  max ${Math.round(s[s.length - 1])} ms`;
};
console.log(`\n${count} participants in ${seconds.toFixed(1)} s (planned ${minutes} min, ≤ ${concurrency} at once) against ${local ? "the local stack" : url}`);
if (args.app) console.log(`  form page   ${stats(timings.page)}`);
console.log(`  open list   ${stats(timings.open)}`);
console.log(`  sign in     ${stats(timings.sign)}`);
const errs = Object.entries(errors);
console.log(errs.length ? `  errors:\n${errs.map(([k, n]) => `    ${n}× ${k}`).join("\n")}` : "  no errors");
await cleanup();
process.exit(errs.length ? 1 : 0);
