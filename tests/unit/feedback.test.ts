// Participant feedback (M2) and event covers: the attendee key in
// localStorage + cookie, the face scale's keyboard rules and copy, the
// cover paths, the notice with the key line, the public cover URL shape.
import { describe, expect, it } from "vitest";
import {
  ATTENDEE_KEY_COOKIE,
  ATTENDEE_KEY_MAX_AGE_S,
  ATTENDEE_KEY_STORAGE,
  ensureAttendeeKey,
  visitKey,
  forgetAttendeeKey,
  keyCookie,
  keyFromCookie,
  readAttendeeKey,
  validKey,
  type KeyEnv,
} from "@/lib/feedback/attendeeKey";
import { FACE_LABELS, RATINGS, distributionBars, faceForKey, feedbackErrorMessage, isRating, tabbableFace, whenPhrase } from "@/lib/feedback/faces";
import { coverPath, coverProblem, coverPublicUrl, isCoverPath, COVER_MAX_BYTES } from "@/lib/covers";
import { upcomingEventsUrl } from "@/lib/feedback/links";
import { LEGAL, NOTICE_VERSION, NOTICE_VERSION_WITHOUT_KEY, noticeVersion } from "@/lib/legal";
import { attendanceFormTexts } from "@/lib/legalContent";
import { safeImageUrl } from "@/lib/public-data";

const A = "0b1e8a3c-4d5f-4a6b-8c7d-9e0f1a2b3c4d";
const B = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f";

/** A browser: a Map as localStorage, a cookie jar that keeps name=value of the last write. */
function fakeEnv(opts: { storage?: Record<string, string> | null; cookie?: string; secure?: boolean; uuid?: string } = {}) {
  const store = opts.storage === null ? null : new Map(Object.entries(opts.storage ?? {}));
  const jar = { value: opts.cookie ?? "", writes: [] as string[] };
  const env: KeyEnv = {
    storage: store && {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => void store.set(k, v),
      removeItem: (k) => void store.delete(k),
    },
    getCookie: () => jar.value,
    setCookie: (v) => {
      jar.writes.push(v);
      const pair = v.split(";")[0]!;
      jar.value = /Max-Age=0/.test(v) ? "" : pair;
    },
    secure: opts.secure ?? false,
    randomUUID: () => opts.uuid ?? A,
  };
  return { env, store, jar };
}

describe("attendee key", () => {
  it("accepts only UUIDs, lowercased", () => {
    expect(validKey(A.toUpperCase())).toBe(A);
    expect(validKey(" " + A + " ")).toBe(A);
    expect(validKey("not-a-key")).toBeNull();
    expect(validKey(null)).toBeNull();
    expect(validKey(`${A}x`)).toBeNull();
  });

  it("reads the key from a cookie header among others", () => {
    expect(keyFromCookie(`sb-auth=xyz; ${ATTENDEE_KEY_COOKIE}=${A}; other=1`)).toBe(A);
    expect(keyFromCookie(`${ATTENDEE_KEY_COOKIE}=garbage`)).toBeNull();
    expect(keyFromCookie("")).toBeNull();
    expect(keyFromCookie(undefined)).toBeNull();
  });

  it("is a first-party cookie for 400 days, SameSite=Lax, Secure only on https", () => {
    expect(ATTENDEE_KEY_MAX_AGE_S).toBe(400 * 86_400);
    expect(keyCookie(A, false)).toBe(`${ATTENDEE_KEY_COOKIE}=${A}; Max-Age=34560000; Path=/; SameSite=Lax`);
    expect(keyCookie(A, true)).toMatch(/; SameSite=Lax; Secure$/);
  });

  it("a visit key is never stored, and the stored key wins", () => {
    const { env, store, jar } = fakeEnv({ secure: true });
    expect(visitKey(env)).toBe(A);
    expect(store!.get(ATTENDEE_KEY_STORAGE)).toBeUndefined();
    expect(jar.writes).toEqual([]);
    ensureAttendeeKey({ ...env, randomUUID: () => B });
    expect(visitKey(env)).toBe(B);
  });

  it("is made on first use and kept in localStorage and the cookie", () => {
    const { env, store, jar } = fakeEnv({ secure: true });
    expect(readAttendeeKey(env)).toBeNull();
    expect(ensureAttendeeKey(env)).toBe(A);
    expect(store!.get(ATTENDEE_KEY_STORAGE)).toBe(A);
    expect(jar.writes.at(-1)).toBe(keyCookie(A, true));
    // The same key every time after.
    expect(ensureAttendeeKey({ ...env, randomUUID: () => B })).toBe(A);
  });

  it("localStorage wins; a key in one place only is copied to the other", () => {
    const both = fakeEnv({ storage: { [ATTENDEE_KEY_STORAGE]: A }, cookie: `${ATTENDEE_KEY_COOKIE}=${B}` });
    expect(readAttendeeKey(both.env)).toBe(A);
    expect(both.jar.value).toBe(`${ATTENDEE_KEY_COOKIE}=${A}`);

    const cookieOnly = fakeEnv({ cookie: `${ATTENDEE_KEY_COOKIE}=${B}` });
    expect(readAttendeeKey(cookieOnly.env)).toBe(B);
    expect(cookieOnly.store!.get(ATTENDEE_KEY_STORAGE)).toBe(B);

    const storageOnly = fakeEnv({ storage: { [ATTENDEE_KEY_STORAGE]: A } });
    expect(readAttendeeKey(storageOnly.env)).toBe(A);
    expect(storageOnly.jar.value).toBe(`${ATTENDEE_KEY_COOKIE}=${A}`);
  });

  it("works with storage blocked (cookie only) and does not rewrite a consistent key", () => {
    const blocked = fakeEnv({ storage: null });
    expect(ensureAttendeeKey(blocked.env)).toBe(A);
    expect(readAttendeeKey(blocked.env)).toBe(A);
    const writes = blocked.jar.writes.length;
    const consistent = fakeEnv({ storage: { [ATTENDEE_KEY_STORAGE]: A }, cookie: `${ATTENDEE_KEY_COOKIE}=${A}` });
    readAttendeeKey(consistent.env);
    expect(consistent.jar.writes).toHaveLength(0);
    expect(writes).toBe(1);
  });

  it("ignores a broken stored value and survives a throwing storage", () => {
    const broken = fakeEnv({ storage: { [ATTENDEE_KEY_STORAGE]: "{oops" }, uuid: B });
    expect(ensureAttendeeKey(broken.env)).toBe(B);
    const throwing: KeyEnv = { ...fakeEnv().env, storage: { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("full"); }, removeItem: () => {} } };
    expect(ensureAttendeeKey(throwing)).toBe(A);
  });

  it("is forgotten in both places", () => {
    const { env, store, jar } = fakeEnv({ storage: { [ATTENDEE_KEY_STORAGE]: A }, cookie: `${ATTENDEE_KEY_COOKIE}=${A}` });
    forgetAttendeeKey(env);
    expect(store!.has(ATTENDEE_KEY_STORAGE)).toBe(false);
    expect(jar.writes.at(-1)).toMatch(/Max-Age=0/);
    expect(readAttendeeKey(env)).toBeNull();
  });
});

describe("face scale", () => {
  it("has five steps from Not great to Amazing", () => {
    expect(RATINGS).toEqual([1, 2, 3, 4, 5]);
    expect(FACE_LABELS[1]).toBe("Not great");
    expect(FACE_LABELS[5]).toBe("Amazing");
    expect(isRating(3)).toBe(true);
    expect(isRating(0)).toBe(false);
    expect(isRating("3")).toBe(false);
  });

  it("moves with the arrows (wrapping), Home and End; other keys do nothing", () => {
    expect(faceForKey(3, "ArrowRight")).toBe(4);
    expect(faceForKey(5, "ArrowRight")).toBe(1);
    expect(faceForKey(3, "ArrowDown")).toBe(4);
    expect(faceForKey(3, "ArrowLeft")).toBe(2);
    expect(faceForKey(1, "ArrowLeft")).toBe(5);
    expect(faceForKey(2, "ArrowUp")).toBe(1);
    expect(faceForKey(4, "Home")).toBe(1);
    expect(faceForKey(2, "End")).toBe(5);
    expect(faceForKey(null, "ArrowRight")).toBe(1);
    expect(faceForKey(null, "ArrowLeft")).toBe(5);
    expect(faceForKey(3, "Enter")).toBeNull();
    expect(faceForKey(3, "a")).toBeNull();
  });

  it("keeps one face in the tab order: the chosen one, else the first", () => {
    expect(tabbableFace(null)).toBe(1);
    expect(tabbableFace(4)).toBe(4);
  });

  it("says when the event was (Berlin days)", () => {
    const now = new Date("2026-12-13T10:00:00Z"); // a Sunday
    expect(whenPhrase("2026-12-13T08:00:00Z", now)).toBe("today");
    expect(whenPhrase("2026-12-12T19:00:00Z", now)).toBe("yesterday");
    expect(whenPhrase("2026-12-10T19:00:00Z", now)).toBe("on Thursday");
    expect(whenPhrase("2026-12-02T19:00:00Z", now)).toBe("on 2 Dec");
    // 23:30 UTC on the 11th is already the 12th in Berlin: yesterday.
    expect(whenPhrase("2026-12-11T23:30:00Z", now)).toBe("yesterday");
  });

  it("draws the distribution relative to the largest step", () => {
    expect(distributionBars({ "1": 0, "2": 1, "3": 2, "4": 4, "5": 2 }).map((b) => b.width)).toEqual([0, 25, 50, 100, 50]);
    expect(distributionBars({}).every((b) => b.width === 0)).toBe(true);
  });

  it("turns API errors into friendly messages", () => {
    expect(feedbackErrorMessage("rate_limited", "Too many requests – please try again later")).toMatch(/wait a few minutes/);
    expect(feedbackErrorMessage("rate_limited", "You have already thanked this team 3 times – they got it!")).toMatch(/they got it/);
    expect(feedbackErrorMessage("closed")).toBe("This event no longer takes feedback.");
    expect(feedbackErrorMessage("invalid_input", "event: Invalid UUID")).toMatch(/doesn't look right/);
    expect(feedbackErrorMessage("failed")).toMatch(/try again/);
  });
});

describe("event covers", () => {
  it("are one object per upload in the event's folder", () => {
    const p = coverPath(A, "image/jpeg", B);
    expect(p).toBe(`${A}/${B}.jpg`);
    expect(isCoverPath(p)).toBe(true);
    expect(isCoverPath(coverPath(A, "image/avif", B))).toBe(true);
    expect(isCoverPath(`${A}/../${B}.jpg`)).toBe(false);
    expect(isCoverPath(`${A}/${B}.svg`)).toBe(false);
    expect(isCoverPath(`other/${B}.jpg`)).toBe(false);
  });

  it("take JPG, PNG, WebP, AVIF up to 5 MB", () => {
    expect(coverProblem({ type: "image/webp", size: 1000 })).toBeNull();
    expect(coverProblem({ type: "image/heic", size: 1000 })).toMatch(/HEIC/);
    expect(coverProblem({ type: "image/svg+xml", size: 1000 })).not.toBeNull();
    expect(coverProblem({ type: "image/png", size: COVER_MAX_BYTES + 1 })).toMatch(/5 MB/);
  });

  it("have the public-object URL next.config.ts optimises", () => {
    expect(coverPublicUrl(`${A}/${B}.png`, "https://abc.supabase.co/")).toBe(`https://abc.supabase.co/storage/v1/object/public/event-covers/${A}/${B}.png`);
    expect(coverPublicUrl("x.png", "https://abc.supabase.co")).toBeNull();
  });

  it("site_events' path becomes the absolute public URL on the website, other hosts are refused", () => {
    const path = `/storage/v1/object/public/event-covers/${A}/${B}.webp`;
    expect(safeImageUrl(path, "https://abc.supabase.co")).toBe(`https://abc.supabase.co${path}`);
    expect(safeImageUrl(path, undefined)).toBeNull();
    expect(safeImageUrl("https://evil.example/storage/v1/object/public/x.jpg", "https://abc.supabase.co")).toBeNull();
  });
});

describe("links", () => {
  it("'all caught up' links the public website's events", () => {
    expect(upcomingEventsUrl({ PUBLIC_SITE_URL: "https://esnmesa.org/" })).toBe("https://esnmesa.org/events");
    expect(upcomingEventsUrl({ PUBLIC_SITE_HOSTS: "esnmesa.org" })).toBe("https://esnmesa.org/events");
    expect(upcomingEventsUrl({ NODE_ENV: "development" })).toBe("/site/events");
    expect(upcomingEventsUrl({ NODE_ENV: "production" })).toBeNull();
  });
});

describe("the check-in notice with the attendee key", () => {
  it("has a new version; the old one stays for sign-ins without a key", () => {
    expect(NOTICE_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(NOTICE_VERSION_WITHOUT_KEY).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // Both changed together on 2026-12-19 (funding questions required): equal since. The two
    // texts differ only by the browser-ID paragraph, and a stored key shows it was shown.
    expect(NOTICE_VERSION >= NOTICE_VERSION_WITHOUT_KEY).toBe(true);
    expect(noticeVersion(true)).toBe(LEGAL.notice_version);
    expect(noticeVersion(false)).toBe(LEGAL.notice_version_without_key);
  });

  it("explains the optional browser ID – only where it is offered", () => {
    const withKey = attendanceFormTexts({ attendeeKey: true });
    const without = attendanceFormTexts();
    expect(withKey.attendeeKey).toBe(true);
    expect(without.attendeeKey).toBe(false);
    expect(withKey.dataProcessing).toContain("this browser keeps a random ID");
    expect(withKey.dataProcessing).toContain("Without the tick nothing is stored on your device");
    expect(without.dataProcessing).not.toContain("random ID");
    // Before the right to object, which stays in both.
    expect(withKey.dataProcessing.indexOf("random ID")).toBeLessThan(withKey.dataProcessing.indexOf("You can object"));
    expect(without.dataProcessing).toContain("You can object");
    expect(withKey.dataProcessing).toContain('<a target="_blank" rel="noopener" href="/feedback">');
  });
});
