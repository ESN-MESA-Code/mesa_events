import { describe, expect, it } from "vitest";
import {
  LOCKED,
  SITE_UNLOCK_PATH,
  hashSitePassword,
  lockPageHtml,
  mayViewSite,
  openWhileLocked,
  siteAccessCookieValue,
  siteAccessSecret,
  sitePasswordError,
  verifySitePassword,
} from "@/lib/siteAccess";

const SECRET = "a-server-secret-of-some-length";
const hash = hashSitePassword("correct horse battery");

describe("site password hash", () => {
  it("verifies the right password only", () => {
    expect(hash).toMatch(/^scrypt\$16384\$8\$1\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
    expect(verifySitePassword("correct horse battery", hash)).toBe(true);
    expect(verifySitePassword("correct horse batter", hash)).toBe(false);
    expect(verifySitePassword("Correct horse battery", hash)).toBe(false);
    expect(verifySitePassword("", hash)).toBe(false);
  });

  it("salts every hash", () => {
    expect(hashSitePassword("correct horse battery")).not.toBe(hash);
  });

  it("refuses without a stored password and malformed or tampered hashes", () => {
    expect(verifySitePassword("anything", null)).toBe(false);
    expect(verifySitePassword("anything", "")).toBe(false);
    expect(verifySitePassword("correct horse battery", "plain-text")).toBe(false);
    expect(verifySitePassword("correct horse battery", hash.replace("scrypt$16384", "scrypt$1048576"))).toBe(false);
    expect(verifySitePassword("correct horse battery", hash.replace(/\$[^$]+$/, "$AAAA"))).toBe(false);
    expect(verifySitePassword("x".repeat(201), hash)).toBe(false);
  });

  it("new passwords: 10 to 200 characters", () => {
    expect(sitePasswordError("short")).toMatch(/At least 10/);
    expect(sitePasswordError("          ")).toMatch(/At least 10/);
    expect(sitePasswordError("long enough!")).toBeNull();
    expect(sitePasswordError("x".repeat(201))).toMatch(/At most 200/);
  });
});

describe("site access cookie", () => {
  const cookie = siteAccessCookieValue(hash, SECRET)!;

  it("opens the site with the cookie of the current password", () => {
    expect(mayViewSite({ enabled: true, passwordHash: hash }, cookie, SECRET)).toBe(true);
  });

  it("stays locked without, with a forged or an old password's cookie", () => {
    const state = { enabled: true, passwordHash: hash };
    expect(mayViewSite(state, undefined, SECRET)).toBe(false);
    expect(mayViewSite(state, "forged", SECRET)).toBe(false);
    expect(mayViewSite(state, siteAccessCookieValue(hash, "another-secret-entirely")!, SECRET)).toBe(false);
    // A new password signs every browser out.
    expect(mayViewSite({ enabled: true, passwordHash: hashSitePassword("correct horse battery") }, cookie, SECRET)).toBe(false);
  });

  it("fails closed: no password, no secret, unreadable setting", () => {
    expect(siteAccessCookieValue(null, SECRET)).toBeNull();
    expect(siteAccessCookieValue(hash, null)).toBeNull();
    expect(mayViewSite({ enabled: true, passwordHash: hash }, cookie, null)).toBe(false);
    expect(mayViewSite(LOCKED, cookie, SECRET)).toBe(false);
    expect(LOCKED.enabled).toBe(true);
  });

  it("the switch off opens the site to everyone", () => {
    expect(mayViewSite({ enabled: false, passwordHash: null }, undefined, null)).toBe(true);
  });

  it("the secret: SITE_ACCESS_SECRET, else the service-role key, at least 16 characters", () => {
    expect(siteAccessSecret({ SITE_ACCESS_SECRET: "s".repeat(32), SUPABASE_SERVICE_ROLE_KEY: "k".repeat(32) })).toBe("s".repeat(32));
    expect(siteAccessSecret({ SUPABASE_SERVICE_ROLE_KEY: "k".repeat(32) })).toBe("k".repeat(32));
    expect(siteAccessSecret({ SITE_ACCESS_SECRET: "short" })).toBeNull();
    expect(siteAccessSecret({})).toBeNull();
  });
});

describe("what answers while locked", () => {
  it("only Next.js's files and the tab icons", () => {
    for (const p of ["/_next/static/chunks/a.js", "/favicon.ico", "/icon.svg", "/apple-icon.png"]) expect(openWhileLocked(p), p).toBe(true);
    for (const p of ["/", "/events", "/events/ski-day/calendar.ics", "/site", "/site/events", "/site/og.png", "/site/photos/a.jpg", "/robots.txt", "/sitemap.xml", "/site/opengraph-image-abc"]) {
      expect(openWhileLocked(p), p).toBe(false);
    }
  });
});

describe("password page", () => {
  it("posts to the unlock path and returns to the page, escaped", () => {
    const html = lockPageHtml({ next: '/events?x="><script>alert(1)</script>', hasPassword: true });
    expect(html).toContain(`action="${SITE_UNLOCK_PATH}"`);
    expect(html).toContain('name="next" value="/events?x=&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;"');
    expect(html).not.toContain("<script");
    expect(html).toContain('content="noindex, nofollow"');
    expect(html).not.toContain('role="alert"');
  });

  it("says why", () => {
    expect(lockPageHtml({ next: "/", hasPassword: true, reason: "wrong" })).toContain("That password is not right.");
    expect(lockPageHtml({ next: "/", hasPassword: true, reason: "too_many" })).toContain("Too many attempts");
    expect(lockPageHtml({ next: "/", hasPassword: false })).toContain("The website is not open yet.");
  });
});
