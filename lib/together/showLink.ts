// Signed show mode links for open audiences (spec "Show mode": public links
// work without login and expire after 24 h). The link carries its settings,
// `exp` (Unix seconds) and `sig` = HMAC-SHA256 over the canonical settings
// query and exp, keyed with SHOW_LINK_SECRET (else derived from the service
// role key; a fixed key in development only). /show and /show/data verify it
// before serving any data. Server only (tests/unit/together.test.ts).
import crypto from "node:crypto";
import { parseShowSettings, showQuery, type ShowSettings } from "@/lib/together/show";

export const SHOW_LINK_HOURS = 24;
const DEV_SECRET = "mesa-show-links-development-only-not-for-production";

/** The signing key: SHOW_LINK_SECRET (≥ 32 characters), else one derived from the service role key, else (development) a fixed one. */
export function showLinkSecret(env: Record<string, string | undefined> = process.env): string {
  const own = env.SHOW_LINK_SECRET?.trim();
  if (own && own.length >= 32) return own;
  if (env.SUPABASE_SERVICE_ROLE_KEY) return crypto.createHmac("sha256", env.SUPABASE_SERVICE_ROLE_KEY).update("show-link").digest("hex");
  if (env.NODE_ENV !== "production") return DEV_SECRET;
  throw new Error("SHOW_LINK_SECRET or SUPABASE_SERVICE_ROLE_KEY must be set");
}

function signature(query: string, exp: number, secret: string): string {
  return crypto.createHmac("sha256", secret).update(`show:v1|${query}|${exp}`).digest("base64url");
}

/** The query "audience=public&slides=…&speed=1&window=…&exp=…&sig=…" for a public audience, valid for 24 hours. */
export function signShowLink(settings: ShowSettings, now = Date.now(), secret = showLinkSecret()): { url: string; expiresAt: number } {
  const s = { ...settings, audience: "public" as const };
  const query = showQuery(s);
  const exp = Math.floor(now / 1000) + SHOW_LINK_HOURS * 3600;
  return { url: `${query}&exp=${exp}&sig=${signature(query, exp, secret)}`, expiresAt: exp * 1000 };
}

export type ShowLinkCheck = { ok: true; settings: ShowSettings; expiresAt: number } | { ok: false; reason: "missing" | "invalid" | "expired" };

type Params = URLSearchParams | Record<string, string | string[] | undefined>;
const get = (p: Params, k: string) => {
  if (p instanceof URLSearchParams) return p.get(k) ?? undefined;
  const v = p[k];
  return Array.isArray(v) ? v[0] : v;
};
/** A parameter given more than once (a link with an extra "&audience=…" is not the signed one). */
const repeated = (p: Params, k: string) => (p instanceof URLSearchParams ? p.getAll(k).length > 1 : Array.isArray(p[k]) && (p[k] as string[]).length > 1);

/**
 * Checks a public link: the signature over exactly these settings (any
 * change to them breaks it), not expired, and not valid for longer than a
 * freshly made link would be.
 */
export function verifyShowLink(p: Params, now = Date.now(), secret = showLinkSecret()): ShowLinkCheck {
  const sig = get(p, "sig");
  const expRaw = get(p, "exp");
  if (!sig || !expRaw) return { ok: false, reason: "missing" };
  if (!/^\d{1,12}$/.test(expRaw)) return { ok: false, reason: "invalid" };
  if (["audience", "slides", "speed", "window", "exp", "sig"].some((k) => repeated(p, k))) return { ok: false, reason: "invalid" };
  const exp = Number(expRaw);
  const settings = parseShowSettings(p);
  if (settings.audience !== "public" || get(p, "audience") !== "public") return { ok: false, reason: "invalid" };
  const query = showQuery(settings);
  // The parameters as given must be the canonical ones (no unsigned extras slipping through a lenient parser).
  const given = new URLSearchParams({
    audience: get(p, "audience") ?? "",
    slides: get(p, "slides") ?? "",
    speed: get(p, "speed") ?? "",
    window: get(p, "window") ?? "",
  }).toString();
  const expected = Buffer.from(signature(query, exp, secret));
  const actual = Buffer.from(sig);
  if (given !== query || expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return { ok: false, reason: "invalid" };
  const nowS = Math.floor(now / 1000);
  if (exp <= nowS) return { ok: false, reason: "expired" };
  if (exp > nowS + SHOW_LINK_HOURS * 3600 + 300) return { ok: false, reason: "invalid" };
  return { ok: true, settings, expiresAt: exp * 1000 };
}
