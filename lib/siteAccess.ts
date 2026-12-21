// The public website behind a password (2026-12-21; migration
// 20261221100000_site_access.sql). Until the website goes public, proxy.ts
// answers every page of it with a password page; a correct password leaves a
// cookie and the site opens for that browser. IT sets the password and
// switches the protection off on Admin → Public website.
//
// - The password is stored as an scrypt hash with its own salt.
// - The cookie is an HMAC over that hash with a server secret
//   (SITE_ACCESS_SECRET, else the service-role key): it cannot be forged
//   without the secret, and a new password signs every browser out.
// - Fail closed: no row, no password, a database error or no secret keep the
//   site locked.
// - Wrong passwords are rate-limited per client and overall (proxy.ts).
//
// Pure apart from node:crypto, so tests/unit/siteAccess.test.ts covers it. Server only.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { AttemptLimiter } from "@/lib/staging/access";

type Env = Record<string, string | undefined>;

export const SITE_ACCESS_COOKIE = "mesa_site_access";
/** Where the password form posts to – on the public host and on the app host's /site preview. */
export const SITE_UNLOCK_PATH = "/site/unlock";
/** A browser stays signed in to the website this long. */
export const SITE_ACCESS_MAX_AGE = 30 * 24 * 60 * 60;
export const SITE_PASSWORD_MIN = 10;
export const SITE_PASSWORD_MAX = 200;

/** The protection as stored (public.site_access). */
export interface SiteAccessState {
  enabled: boolean;
  passwordHash: string | null;
}

/** What the proxy assumes when it cannot read the setting: locked, no password. */
export const LOCKED: SiteAccessState = Object.freeze({ enabled: true, passwordHash: null });

// scrypt: 16 MiB of memory, about 50 ms – only on a password attempt, never per page view.
const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 32;

export function hashSitePassword(password: string, salt: Buffer = randomBytes(16)): string {
  const hash = scryptSync(password.normalize("NFC"), salt, KEYLEN, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

/** Whether `password` matches the stored hash (constant time). False for anything malformed. */
export function verifySitePassword(password: string, stored: string | null | undefined): boolean {
  if (!stored || typeof password !== "string" || !password || password.length > SITE_PASSWORD_MAX) return false;
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [n, r, p] = parts.slice(1, 4).map(Number);
  // Only the parameters this file writes: a tampered row cannot make the server burn memory.
  if (n !== N || r !== R || p !== P) return false;
  try {
    const salt = Buffer.from(parts[4]!, "base64url");
    const expected = Buffer.from(parts[5]!, "base64url");
    if (salt.length < 8 || expected.length !== KEYLEN) return false;
    const given = scryptSync(password.normalize("NFC"), salt, KEYLEN, { N: n, r, p });
    return timingSafeEqual(given, expected);
  } catch {
    return false;
  }
}

/** Why a new password is refused, or null. */
export function sitePasswordError(password: string): string | null {
  if (password.trim().length < SITE_PASSWORD_MIN) return `At least ${SITE_PASSWORD_MIN} characters.`;
  if (password.length > SITE_PASSWORD_MAX) return `At most ${SITE_PASSWORD_MAX} characters.`;
  return null;
}

/** The secret the cookie is signed with, or null (then nobody gets in). */
export function siteAccessSecret(env: Env = process.env): string | null {
  const s = env.SITE_ACCESS_SECRET || env.SUPABASE_SERVICE_ROLE_KEY || "";
  return s.length >= 16 ? s : null;
}

/** The cookie's value for the current password, or null without a password or secret. */
export function siteAccessCookieValue(passwordHash: string | null, secret: string | null): string | null {
  if (!passwordHash || !secret) return null;
  return createHmac("sha256", secret).update(`mesa-site-access:v1:${passwordHash}`).digest("base64url");
}

/** Whether a request may see the website. */
export function mayViewSite(state: SiteAccessState, cookie: string | undefined, secret: string | null): boolean {
  if (!state.enabled) return true;
  const expected = siteAccessCookieValue(state.passwordHash, secret);
  if (!expected || !cookie) return false;
  const a = Buffer.from(cookie);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Paths that answer while the site is locked: the scripts and styles of
 * Next.js (no content) and the tab icons. Everything else – pages, photos,
 * Open Graph images, the calendar files – waits for the password.
 */
export function openWhileLocked(pathname: string): boolean {
  return pathname.startsWith("/_next/") || pathname.startsWith("/__nextjs") || ["/favicon.ico", "/icon.svg", "/apple-icon.png"].includes(pathname);
}

/** Wrong passwords: 10 per client and 100 overall per 15 minutes. */
export const siteUnlockLimiter = new AttemptLimiter(10, 100, 15 * 60_000);

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export type LockReason = "locked" | "wrong" | "too_many" | "no_password";

const MESSAGES: Record<Exclude<LockReason, "locked">, string> = {
  wrong: "That password is not right.",
  too_many: "Too many attempts – try again in 15 minutes.",
  no_password: "The website is not open yet.",
};

/**
 * The password page: plain HTML with its own styles and no scripts (the
 * website's CSP applies). `next` is where the browser returns after the
 * password (a path on this site).
 */
export function lockPageHtml(opts: { next: string; reason?: LockReason; hasPassword: boolean }): string {
  const message = opts.reason && opts.reason !== "locked" ? MESSAGES[opts.reason] : !opts.hasPassword ? MESSAGES.no_password : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>ESN MESA – coming soon</title>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#2E3192;color:#171B2C;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;padding:24px}
main{background:#fff;border-radius:20px;max-width:400px;width:100%;padding:32px;box-shadow:0 10px 40px rgba(0,0,0,.25)}
img{height:44px;width:auto;display:block;margin-bottom:20px}
h1{font-size:22px;margin:0 0 6px}
p{margin:0 0 20px;color:#4B5163}
label{display:block;font-size:14px;font-weight:600;margin-bottom:6px}
input{width:100%;font:inherit;padding:10px 12px;border:1px solid #C9CCD6;border-radius:10px}
input:focus{outline:2px solid #00AEEF;outline-offset:1px}
button{margin-top:14px;width:100%;font:inherit;font-weight:700;color:#fff;background:#EC008C;border:0;border-radius:10px;padding:11px}
button:hover{background:#c90077}
.error{background:#FDECEC;color:#8E1B1B;border-radius:10px;padding:8px 12px;font-size:14px;margin:0 0 16px}
</style>
</head>
<body>
<main>
<img src="/esn-mesa-logo.png" alt="ESN MESA">
<h1>Coming soon</h1>
<p>Our new website is not public yet. If you have the preview password, enter it below.</p>
${message ? `<p class="error" role="alert">${escape(message)}</p>` : ""}<form method="post" action="${SITE_UNLOCK_PATH}">
<input type="hidden" name="next" value="${escape(opts.next)}">
<label for="site-password">Password</label>
<input id="site-password" name="password" type="password" autocomplete="current-password" required maxlength="${SITE_PASSWORD_MAX}" autofocus>
<button type="submit">Open the website</button>
</form>
</main>
</body>
</html>`;
}

/** robots.txt while locked: nothing to crawl. */
export const LOCKED_ROBOTS_TXT = "User-agent: *\nDisallow: /\n";
