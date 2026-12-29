// "Who does what", on the big picture: MESA's teams in a sentence or two each.
// How a team works in detail is for its own handover to explain. **bold** as
// in missions.ts.
import type { AppRole } from "@/lib/roles";

export interface Team {
  id: string;
  title: string;
  emoji: string;
  does: string;
  /** The team's own page, linked for whoever has one of the roles. */
  page?: { href: string; label: string; roles: AppRole[] };
}

export const TEAMS: Team[] = [
  { id: "oc", title: "OC", emoji: "🎯", does: "The member who organises an event: writes its description, sets the price, signs off the attendance list and writes the report." },
  { id: "helper", title: "Helper", emoji: "🙋", does: "Helps the OC on the day: welcomes people, shows the QR code, takes photos." },
  { id: "events", title: "Events team", emoji: "🗓️", does: "Turns ideas into the month's schedule, puts the teams together, and decides when an event moves or is cancelled.", page: { href: "/team/events", label: "Open your team's page", roles: ["events"] } },
  { id: "comms", title: "Comms", emoji: "📣", does: "Approves the descriptions, sets up registration on pretix and advertises the events.", page: { href: "/team/comms", label: "Open your team's page", roles: ["comms"] } },
  { id: "finance", title: "Finance", emoji: "💶", does: "Approves each event's price, checks the paper receipts and cash boxes, and pays people back once a month.", page: { href: "/team/finance", label: "Open your team's page", roles: ["finance"] } },
  { id: "internal", title: "HR", emoji: "🧩", does: "Plans office hours, Stammtisch and internal events, and handles room requests.", page: { href: "/team/internal", label: "Open your team's page", roles: ["hr", "board"] } },
  { id: "board", title: "Board", emoji: "🧭", does: "Keeps an eye on members and attendance numbers, and uploads the events to ESN Activities.", page: { href: "/team/shared", label: "Open the team dashboard", roles: ["executive", "board"] } },
  { id: "admin", title: "IT", emoji: "🛠️", does: "Looks after MESA itself: roles, settings, and your feedback on the app.", page: { href: "/admin", label: "Open Admin", roles: ["admin"] } },
];
