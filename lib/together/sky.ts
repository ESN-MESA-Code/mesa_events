// The Constellation map's geometry (spec "Constellation map"): every member
// who contributed and may be drawn is a star of equal size; every event
// connects its people as a small spanning tree (the first OC is the hub,
// further OCs hang on it, helpers on the OCs in turn) instead of all pairs;
// a seeded force-directed layout (d3-force) puts people who often work
// together close, the same way on every visit and server (fixed start
// positions, a seeded random source, a fixed number of ticks) and is cached
// per input. Attendees are stardust: one faint dot per check-in near the
// event's people, seeded per event. Pure (tests/unit/together.test.ts).
import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationLinkDatum, type SimulationNodeDatum } from "d3-force";
import type { Family } from "@/lib/appreciation/colors";
import { hashString, seededRandom } from "@/lib/together/random";

/** What the sky needs of a contributor (together_data / show_data). */
export interface SkyPerson {
  role: "oc" | "helper";
  star_id: string | null;
  star_name: string | null;
}

export interface SkyEventInput {
  id: string;
  title: string;
  week: number;
  family: Family;
  checkins: number;
  /** Check-ins that came to another event too (brighter dust). */
  returning?: number;
  /** Country codes of the event's check-ins (the countries strip). */
  countryCodes?: string[];
  contributors: SkyPerson[];
}

export interface SkyStar {
  id: string;
  /** null: an unnamed star (members-only level on public screens). */
  name: string | null;
  x: number;
  y: number;
}

export interface SkyEvent {
  id: string;
  title: string;
  week: number;
  family: Family;
  checkins: number;
  returning: number;
  countryCodes: string[];
  /** Star ids of the event's people (hidden members are not part of it). */
  stars: string[];
  /** The spanning tree: pairs of star ids. */
  edges: [string, string][];
  /** Centre of the event's stars (its stardust cloud). */
  cx: number;
  cy: number;
}

export interface Sky {
  width: number;
  height: number;
  stars: SkyStar[];
  events: SkyEvent[];
}

export const SKY_WIDTH = 1344;
export const SKY_HEIGHT = 610;
const MARGIN = 40;
const TICKS = 300;

/** The spanning tree of one event: OC as hub, helpers attached (no hairball for big events). */
export function eventTree(people: SkyPerson[]): [string, string][] {
  const seen = new Set<string>();
  const stars = people.filter((p) => {
    if (!p.star_id || seen.has(p.star_id)) return false;
    seen.add(p.star_id);
    return true;
  });
  if (stars.length < 2) return [];
  const ocs = stars.filter((p) => p.role === "oc").map((p) => p.star_id!);
  const helpers = stars.filter((p) => p.role !== "oc").map((p) => p.star_id!);
  const hub = ocs[0] ?? helpers.shift()!;
  const anchors = ocs.length ? ocs : [hub];
  const edges: [string, string][] = ocs.slice(1).map((id) => [hub, id]);
  helpers.forEach((id, i) => edges.push([anchors[i % anchors.length]!, id]));
  return edges;
}

interface Node extends SimulationNodeDatum {
  id: string;
}

const cache = new Map<string, Map<string, { x: number; y: number }>>();
const CACHE_MAX = 24;

/**
 * Seeded force layout of the stars: same ids and edges, same positions.
 * Start positions are a sunflower spiral in an order derived from the ids
 * (not names, not counts); repeated collaborations pull harder.
 */
export function layoutStars(ids: string[], edges: [string, string][], width = SKY_WIDTH, height = SKY_HEIGHT): Map<string, { x: number; y: number }> {
  const sorted = [...new Set(ids)].sort();
  const key = `${width}x${height}|${sorted.join(",")}|${edges.map((e) => [...e].sort().join("-")).sort().join(",")}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const order = [...sorted].sort((a, b) => hashString(a) - hashString(b) || a.localeCompare(b));
  const nodes: Node[] = order.map((id, i) => {
    const r = Math.sqrt((i + 0.5) / Math.max(order.length, 1));
    const t = i * 2.399963;
    return { id, x: r * 300 * Math.cos(t), y: r * 300 * Math.sin(t) };
  });
  const known = new Set(sorted);
  const links: SimulationLinkDatum<Node>[] = edges.filter(([a, b]) => known.has(a) && known.has(b) && a !== b).map(([a, b]) => ({ source: a, target: b }));
  const sim = forceSimulation(nodes)
    .randomSource(seededRandom(key))
    .force("charge", forceManyBody().strength(-90).distanceMax(400))
    .force("link", forceLink<Node, SimulationLinkDatum<Node>>(links).id((n) => n.id).distance(46).strength(0.35))
    .force("collide", forceCollide(18))
    .force("x", forceX(0).strength(0.04))
    .force("y", forceY(0).strength(0.07))
    .force("center", forceCenter(0, 0))
    .stop();
  for (let i = 0; i < TICKS; i++) sim.tick();

  const xs = nodes.map((n) => n.x ?? 0);
  const ys = nodes.map((n) => n.y ?? 0);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const sx = maxX - minX || 1;
  const sy = maxY - minY || 1;
  const out = new Map<string, { x: number; y: number }>();
  for (const n of nodes) {
    const x = nodes.length === 1 ? width / 2 : MARGIN + (((n.x ?? 0) - minX) / sx) * (width - 2 * MARGIN);
    const y = nodes.length === 1 ? height / 2 : MARGIN + (((n.y ?? 0) - minY) / sy) * (height - 2 * MARGIN);
    out.set(n.id, { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
  }
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(key, out);
  return out;
}

/** The whole sky of a semester (every event so far), laid out once: the week slider only filters it. */
export function buildSky(events: SkyEventInput[], width = SKY_WIDTH, height = SKY_HEIGHT): Sky {
  const names = new Map<string, string | null>();
  const trees = events.map((e) => {
    for (const p of e.contributors) if (p.star_id && !names.has(p.star_id)) names.set(p.star_id, p.star_name);
    return eventTree(e.contributors);
  });
  const positions = layoutStars([...names.keys()], trees.flat(), width, height);
  const stars: SkyStar[] = [...positions.entries()]
    .map(([id, pos]) => ({ id, name: names.get(id) ?? null, ...pos }))
    .sort((a, b) => a.id.localeCompare(b.id));
  const skyEvents: SkyEvent[] = events.map((e, i) => {
    const ids = [...new Set(e.contributors.flatMap((p) => (p.star_id ? [p.star_id] : [])))];
    const pts = ids.map((id) => positions.get(id)!).filter(Boolean);
    const rnd = seededRandom(`centre:${e.id}`);
    const cx = pts.length ? pts.reduce((s, p) => s + p.x, 0) / pts.length : MARGIN + rnd() * (width - 2 * MARGIN);
    const cy = pts.length ? pts.reduce((s, p) => s + p.y, 0) / pts.length : MARGIN + rnd() * (height - 2 * MARGIN);
    return {
      id: e.id,
      title: e.title,
      week: e.week,
      family: e.family,
      checkins: e.checkins,
      returning: e.returning ?? 0,
      countryCodes: e.countryCodes ?? [],
      stars: ids,
      edges: trees[i]!,
      cx: Math.round(cx * 10) / 10,
      cy: Math.round(cy * 10) / 10,
    };
  });
  return { width, height, stars, events: skyEvents };
}

/**
 * The same sky drawn into the middle of its canvas, `mx` / `my` from the
 * edges: the page's full-width Constellation fades out at its edges, and the
 * stars stay clear of the fade (stardust still drifts into it).
 */
export function insetSky(sky: Sky, mx: number, my: number): Sky {
  const fx = (sky.width - 2 * mx) / sky.width;
  const fy = (sky.height - 2 * my) / sky.height;
  const x = (v: number) => Math.round((mx + v * fx) * 10) / 10;
  const y = (v: number) => Math.round((my + v * fy) * 10) / 10;
  return {
    ...sky,
    stars: sky.stars.map((s) => ({ ...s, x: x(s.x), y: y(s.y) })),
    events: sky.events.map((e) => ({ ...e, cx: x(e.cx), cy: y(e.cy) })),
  };
}

export interface Dust {
  x: number;
  y: number;
  /** A returning attendee: slightly brighter. */
  bright: boolean;
}

/** Stardust of one event: one dot per check-in (at most `cap`), in a soft cloud around its people, seeded per event. */
export function eventDust(event: Pick<SkyEvent, "id" | "checkins" | "returning" | "cx" | "cy">, cap = 120, width = SKY_WIDTH, height = SKY_HEIGHT): Dust[] {
  const n = Math.min(Math.max(event.checkins, 0), cap);
  const brightShare = event.checkins > 0 ? Math.min(1, (event.returning ?? 0) / event.checkins) : 0;
  const rnd = seededRandom(`dust:${event.id}`);
  const out: Dust[] = [];
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const d = 12 + Math.sqrt(rnd()) * 64;
    const x = Math.min(width - 4, Math.max(4, event.cx + Math.cos(a) * d * 1.4));
    const y = Math.min(height - 4, Math.max(4, event.cy + Math.sin(a) * d));
    out.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, bright: rnd() < brightShare });
  }
  return out;
}

/** The people a star worked with up to `week`, and through which events. */
export function starConnections(sky: Sky, starId: string, week = Infinity) {
  const events = sky.events.filter((e) => e.week <= week && e.stars.includes(starId));
  const peers = new Set<string>();
  for (const e of events) for (const s of e.stars) if (s !== starId) peers.add(s);
  return { events, peers, welcomed: events.reduce((s, e) => s + e.checkins, 0) };
}

/** Countries present in events up to `week` (the strip under the sky grows during Play). */
export function countriesUpTo(sky: Sky, week: number): string[] {
  const set = new Set<string>();
  for (const e of sky.events) if (e.week <= week) for (const c of e.countryCodes) set.add(c);
  return [...set].sort();
}

/** Line colours on the night sky: the families' colours, a little brighter (the mockup's). */
export const SKY_COLORS: Record<Family, string> = {
  party: "#FF4FB3",
  trip: "#3CC8FF",
  culture: "#FF9A4D",
  sport: "#9BE35F",
  social: "#B9B6FF",
};

/** Above this many stars, names show only on hover, focus, selection or zoom. */
export const NAMES_UP_TO = 80;

/** The sky's input from Quilt patches (in the app) or show_data's quilt (on screens). */
export function skyInputs(
  events: { id: string; title: string; week: number; family: Family; checkins: number; returning?: number; countryCodes?: string[]; contributors: SkyPerson[] }[]
): SkyEventInput[] {
  return events.map((e) => ({ ...e, contributors: e.contributors.map((c) => ({ role: c.role, star_id: c.star_id, star_name: c.star_name })) }));
}
