// The staging demo's cast: fictional members with "….demo@<domain>"
// addresses (no real people), and the personas the demo sign-in offers.
// Shared by the seed (lib/staging/seed.ts) and the sign-in (app/staging).
import type { AppRole } from "@/lib/roles";

export interface DemoPerson {
  key: string;
  id: string;
  name: string;
  /** Local part before ".demo@". */
  handle: string;
  roles: AppRole[];
  /** Has not accepted the confidentiality rules yet. */
  newcomer?: boolean;
  /** Volunteers a lot: many events, OC more often. */
  active?: boolean;
}

const id = (n: number) => `d5000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;

// `n` gives the id (stable across resets; never reuse one).
const CAST: Array<Omit<DemoPerson, "id"> & { n: number }> = [
  { n: 1, key: "amara", name: "Amara Okafor", handle: "amara.okafor", roles: ["events"], active: true },
  { n: 3, key: "sofia", name: "Sofia Marino", handle: "sofia.marino", roles: ["comms"], active: true },
  { n: 4, key: "kenji", name: "Kenji Watanabe", handle: "kenji.watanabe", roles: ["comms"] },
  { n: 5, key: "priya", name: "Priya Raman", handle: "priya.raman", roles: ["finance"] },
  { n: 6, key: "mateo", name: "Mateo Álvarez", handle: "mateo.alvarez", roles: ["treasurer"] },
  // The Board (round 2026-12-19): sees every team page.
  { n: 7, key: "elif", name: "Elif Yıldız", handle: "elif.yildiz", roles: ["board"] },
  { n: 8, key: "jonas", name: "Jonas Lindqvist", handle: "jonas.lindqvist", roles: ["executive", "events"] },
  { n: 9, key: "nadia", name: "Nadia Haddad", handle: "nadia.haddad", roles: ["admin"] },
  { n: 10, key: "chloe", name: "Chloé Dubois", handle: "chloe.dubois", roles: [], active: true },
  { n: 11, key: "tomasz", name: "Tomasz Nowicki", handle: "tomasz.nowicki", roles: [], active: true },
  { n: 13, key: "diego", name: "Diego Fernández", handle: "diego.fernandez", roles: [], active: true },
  { n: 16, key: "lea", name: "Léa Fontaine", handle: "lea.fontaine", roles: [] },
  { n: 18, key: "oskar", name: "Oskar Virtanen", handle: "oskar.virtanen", roles: [] },
  { n: 19, key: "zeynep", name: "Zeynep Arslan", handle: "zeynep.arslan", roles: [] },
  { n: 21, key: "hannah", name: "Hannah Becker", handle: "hannah.becker", roles: [] },
  { n: 22, key: "kwame", name: "Kwame Mensah", handle: "kwame.mensah", roles: [] },
  { n: 31, key: "giulia", name: "Giulia Ferri", handle: "giulia.ferri", roles: [] },
  { n: 34, key: "emil", name: "Emil Novák", handle: "emil.novak", roles: ["newbie"] },
  { n: 37, key: "marta", name: "Marta Kovač", handle: "marta.kovac", roles: ["newbie"] },
  { n: 39, key: "hiro", name: "Hiro Takeda", handle: "hiro.takeda", roles: ["newbie"] },
  { n: 40, key: "noor", name: "Noor Al-Sayed", handle: "noor.alsayed", roles: [], newcomer: true },
  // Added later: new ids at the end, the earlier ones stay.
  { n: 41, key: "ines", name: "Ines Kraft", handle: "ines.kraft", roles: ["hr"], active: true },
  { n: 42, key: "marco", name: "Marco Bianchi", handle: "marco.bianchi", roles: ["vice_president", "executive"] },
];

/**
 * Members of the larger demo cast before round 2026-12-19: no longer seeded.
 * The seed still removes them from a database seeded before, by these ids.
 */
export const RETIRED_DEMO_PEOPLE: Array<Pick<DemoPerson, "key" | "id" | "handle">> = [
  { key: "lukas", n: 2, handle: "lukas.brandt" },
  { key: "aisha", n: 12, handle: "aisha.bello" },
  { key: "ingrid", n: 14, handle: "ingrid.solberg" },
  { key: "hamza", n: 15, handle: "hamza.qureshi" },
  { key: "mei", n: 17, handle: "meilin.chen" },
  { key: "rafael", n: 20, handle: "rafael.costa" },
  { key: "anna", n: 23, handle: "anna.kowalska" },
  { key: "yusuf", n: 24, handle: "yusuf.demir" },
  { key: "camila", n: 25, handle: "camila.rojas" },
  { key: "felix", n: 26, handle: "felix.hartmann" },
  { key: "ana", n: 27, handle: "ana.petrovic" },
  { key: "liam", n: 28, handle: "liam.oconnor" },
  { key: "sara", n: 29, handle: "sara.nilsson" },
  { key: "arjun", n: 30, handle: "arjun.mehta" },
  { key: "nikos", n: 32, handle: "nikos.papadakis" },
  { key: "fatima", n: 33, handle: "fatima.elidrissi" },
  { key: "isabel", n: 35, handle: "isabel.moreau" },
  { key: "thanh", n: 36, handle: "thanh.nguyen" },
  { key: "pedro", n: 38, handle: "pedro.santos" },
].map((p) => ({ key: p.key, id: id(p.n), handle: p.handle }));

export const DEMO_PEOPLE: DemoPerson[] = CAST.map(({ n, ...p }) => ({ ...p, id: id(n) }));

export function demoEmail(p: Pick<DemoPerson, "handle">, domain: string): string {
  return `${p.handle}.demo@${domain}`.toLowerCase();
}

export function person(key: string): DemoPerson {
  const p = DEMO_PEOPLE.find((x) => x.key === key);
  if (!p) throw new Error(`No demo person "${key}"`);
  return p;
}

/** A demo address: the local part ends in ".demo" (never a real member). */
export function isDemoEmail(email: string, domain: string): boolean {
  const d = domain.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^[a-z0-9-]+(\\.[a-z0-9-]+)*\\.demo@${d}$`).test(email.toLowerCase());
}

export interface Persona {
  key: string;
  person: string;
  label: string;
  /** What this role sees, for the picker. */
  sees: string;
  /** Where the persona starts. */
  start: string;
}

// The picker on /staging, in the order of the month's workflow.
export const PERSONAS: Persona[] = [
  {
    key: "events",
    person: "amara",
    label: "Events team",
    sees: "Plans the month: turns ideas into the schedule, opens and closes the volunteer form, runs the allocation, adjusts and confirms the roster.",
    start: "/team/events",
  },
  {
    key: "member",
    person: "hannah",
    label: "Member",
    sees: "Any member: proposes ideas, fills in the volunteer form, sees the calendar and claims open slots.",
    start: "/",
  },
  {
    key: "oc",
    person: "chloe",
    label: "OC (organiser)",
    sees: "Owns events: details, description, attendance list, photos and receipts; decides whether an under-staffed event runs.",
    start: "/",
  },
  {
    key: "helper",
    person: "kwame",
    label: "Helper",
    sees: "Helps at events: sees the event and its roster, checks people in, can drop out and claim open slots.",
    start: "/",
  },
  {
    key: "comms",
    person: "sofia",
    label: "Comms team",
    sees: "Reviews descriptions, asks for changes, approves and publishes them; tracks ESN Activities uploads.",
    start: "/team/comms",
  },
  {
    key: "finance",
    person: "priya",
    label: "Finance team",
    sees: "A to-do list: approves event budgets, checks claims and paper receipts (Belege), pays the monthly batches, checks cash boxes. Attendance numbers on the Team dashboard.",
    start: "/team/finance",
  },
  {
    key: "treasurer",
    person: "mateo",
    label: "Treasurer",
    sees: "Finance, plus the reimbursement rules and the pre-approvals for weekend trips.",
    start: "/team/finance",
  },
  {
    key: "hr",
    person: "ines",
    label: "HR",
    sees: "Plans internal events, office hours, Stammtisch, Tuesday Talks and board meetings; books university rooms the OCs ask for; members sign up for duties themselves.",
    start: "/team/internal",
  },
  {
    key: "vice_president",
    person: "marco",
    label: "Vice President",
    sees: "Plans internal events with HR, and reads everything as a member of the executive board.",
    start: "/team/internal",
  },
  {
    key: "executive",
    person: "elif",
    label: "Board",
    sees: "Sees every team page (read-only where it is another team's job), the Team dashboard, budgets and room bookings; names on closed attendance lists.",
    start: "/team/shared",
  },
  {
    key: "admin",
    person: "nadia",
    label: "Admin (IT)",
    sees: "Role mapping, settings, background jobs – and the demo data reset.",
    start: "/admin",
  },
  {
    key: "newcomer",
    person: "noor",
    label: "Newcomer",
    sees: "A new member who has not accepted the confidentiality rules yet: sees them first.",
    start: "/confidentiality",
  },
];

export function persona(key: string): Persona | undefined {
  return PERSONAS.find((p) => p.key === key);
}
