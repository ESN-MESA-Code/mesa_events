// The attendee key (participant feedback, M2): a random UUID this browser
// makes at its first self check-in and sends with every one after it
// (public.sign_in(..., attendee_key)), so /feedback recognises the browser
// without a name. It identifies a browser, not a person, and holds no
// personal data (legal/form-attendee-key.en.md). Kept twice: in
// localStorage next to the saved details (lib/savedDetails.ts), and as a
// first-party cookie (SameSite=Lax, 400 days) – the backup the /feedback
// page can read on the server. Never set for kiosk sign-ins.
// Client code; the parsing helpers are pure, so the server and tests share them.

export const ATTENDEE_KEY_STORAGE = "mesa_attendee_key";
export const ATTENDEE_KEY_COOKIE = "mesa_attendee_key";
/** 400 days, the longest cookie lifetime browsers accept. */
export const ATTENDEE_KEY_MAX_AGE_S = 400 * 24 * 60 * 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A well-formed key (lowercase), or null. */
export function validKey(value: unknown): string | null {
  return typeof value === "string" && UUID.test(value.trim()) ? value.trim().toLowerCase() : null;
}

/** The key in a Cookie header / document.cookie, or null. */
export function keyFromCookie(cookie: string | null | undefined): string | null {
  for (const part of (cookie ?? "").split(";")) {
    const [name, ...rest] = part.split("=");
    if (name?.trim() === ATTENDEE_KEY_COOKIE) return validKey(decodeURIComponent(rest.join("=")));
  }
  return null;
}

/** The Set-Cookie / document.cookie value that keeps `key` for 400 days (Secure on https). */
export function keyCookie(key: string, secure: boolean): string {
  return `${ATTENDEE_KEY_COOKIE}=${key}; Max-Age=${ATTENDEE_KEY_MAX_AGE_S}; Path=/; SameSite=Lax${secure ? "; Secure" : ""}`;
}

/** The cookie value that removes the key. */
export function expiredKeyCookie(secure: boolean): string {
  return `${ATTENDEE_KEY_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax${secure ? "; Secure" : ""}`;
}

/** Where the key lives: the browser by default, injectable for tests. */
export interface KeyEnv {
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
  getCookie: () => string;
  setCookie: (value: string) => void;
  secure: boolean;
  randomUUID: () => string;
}

function browserEnv(): KeyEnv {
  let storage: KeyEnv["storage"] = null;
  try {
    storage = globalThis.localStorage ?? null;
  } catch {
    // Blocked site data: the cookie alone carries the key.
  }
  const doc = typeof document === "undefined" ? null : document;
  return {
    storage,
    getCookie: () => doc?.cookie ?? "",
    setCookie: (value) => {
      if (doc) doc.cookie = value;
    },
    secure: typeof location !== "undefined" && location.protocol === "https:",
    randomUUID: () => crypto.randomUUID(),
  };
}

function stored(env: KeyEnv): string | null {
  try {
    return validKey(env.storage?.getItem(ATTENDEE_KEY_STORAGE));
  } catch {
    return null;
  }
}

/** Writes the key to both places (each may fail on its own: blocked storage, cookies off). */
export function persistKey(key: string, env: KeyEnv = browserEnv()): void {
  try {
    env.storage?.setItem(ATTENDEE_KEY_STORAGE, key);
  } catch {
    // Storage full or blocked – the cookie still has it.
  }
  try {
    env.setCookie(keyCookie(key, env.secure));
  } catch {
    // Cookies off – localStorage still has it.
  }
}

/**
 * This browser's key, or null when it has none. localStorage wins; a key
 * found in only one place is copied to the other (iOS may clear one of them).
 */
export function readAttendeeKey(env: KeyEnv = browserEnv()): string | null {
  const fromStorage = stored(env);
  const fromCookie = keyFromCookie(env.getCookie());
  const key = fromStorage ?? fromCookie;
  // (Blocked storage cannot be fixed: then only a missing cookie is rewritten.)
  if (key && ((env.storage && fromStorage !== key) || fromCookie !== key)) persistKey(key, env);
  return key;
}

/**
 * This browser's key, made on first use (the first self check-in, or picking
 * an event on /feedback) and written again each time – so the 400 days
 * count from the last check-in.
 */
export function ensureAttendeeKey(env: KeyEnv = browserEnv()): string {
  const key = readAttendeeKey(env) ?? validKey(env.randomUUID());
  if (!key) throw new Error("crypto.randomUUID() returned no UUID");
  persistKey(key, env);
  return key;
}

/**
 * A key for this visit only, not stored anywhere: what /feedback uses for a
 * browser whose owner did not ask to be remembered (§ 25 TDDDG – nothing is
 * written to the device without consent; see docs/DECISIONS.md "attendee
 * key: opt-in"). The stored key wins when there is one.
 */
export function visitKey(env: KeyEnv = browserEnv()): string {
  const key = readAttendeeKey(env) ?? validKey(env.randomUUID());
  if (!key) throw new Error("crypto.randomUUID() returned no UUID");
  return key;
}

/** Forgets the key in both places. */
export function forgetAttendeeKey(env: KeyEnv = browserEnv()): void {
  try {
    env.storage?.removeItem(ATTENDEE_KEY_STORAGE);
  } catch {
    // Nothing stored.
  }
  try {
    env.setCookie(expiredKeyCookie(env.secure));
  } catch {
    // Cookies off.
  }
}
