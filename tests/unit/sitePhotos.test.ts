import { describe, expect, it } from "vitest";
import { GALLERY, PHOTOS, photo } from "@/content/site/photos";
import { isPrivateImageHost } from "@/lib/site/photos";

// A photo may be in the gallery and a banner (the same slot object), so compare distinct slots.
const ALL = [...new Set([...Object.values(PHOTOS), ...GALLERY])];

describe("website photo slots", () => {
  it("every photo has real alt text and a consent note", () => {
    for (const p of ALL) {
      expect(p.alt.trim().length, p.src).toBeGreaterThan(10);
      expect(p.alt.toLowerCase(), p.src).not.toMatch(/^(photo|image|picture)\b/);
      expect(p.consent.trim().length, p.src).toBeGreaterThan(0);
    }
  });

  it("slots point into public/site/photos/ with distinct files and a sane focal point", () => {
    expect(new Set(ALL.map((p) => p.src)).size).toBe(ALL.length);
    for (const p of ALL) {
      expect(p.src).toMatch(/^\/site\/photos\/[a-z0-9][a-z0-9._-]*\.(jpe?g|png|webp|avif)$/);
      if (p.focus) {
        expect(p.focus.x).toBeGreaterThanOrEqual(0);
        expect(p.focus.x).toBeLessThanOrEqual(100);
        expect(p.focus.y).toBeGreaterThanOrEqual(0);
        expect(p.focus.y).toBeLessThanOrEqual(100);
      }
    }
  });

  it("the type refuses an empty alt", () => {
    // @ts-expect-error -- alt "" is never a valid alt text
    photo({ src: "/site/photos/x.jpg", alt: "", credit: null, consent: "x", tone: "blue" });
    expect(true).toBe(true);
  });

  it("covers from a private address skip the optimiser", () => {
    expect(isPrivateImageHost("http://127.0.0.1:54321/storage/v1/object/public/a.jpg")).toBe(true);
    expect(isPrivateImageHost("http://localhost:54321/x.jpg")).toBe(true);
    expect(isPrivateImageHost("https://abc.supabase.co/storage/v1/object/public/a.jpg")).toBe(false);
  });
});
