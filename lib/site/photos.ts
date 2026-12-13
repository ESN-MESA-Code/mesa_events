// Server side of the photo pipeline: whether a photo slot's file is there,
// and its blur placeholder (a 16 px wide WebP from sharp, which Next.js
// ships for image optimisation; a flat colour if sharp is unavailable).
// Runs when a page is generated – never in the browser.
import fs from "node:fs";
import path from "node:path";
import type { SiteTone } from "@/content/site/photos";

export const TONE_HEX: Record<SiteTone, string> = {
  blue: "#2E3192",
  cyan: "#00AEEF",
  magenta: "#EC008C",
  green: "#7AC143",
  orange: "#F47B20",
};

const PUBLIC_DIR = path.join(process.cwd(), "public");

/** The slot's file exists in public/ (checked at build / revalidation). */
export function photoExists(src: string): boolean {
  if (!src.startsWith("/site/photos/") || src.includes("..")) return false;
  return fs.existsSync(path.join(PUBLIC_DIR, src));
}

/** A flat colour as a blur placeholder (remote covers, or no sharp). */
export function colourPlaceholder(hex: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="5"><rect width="8" height="5" fill="${hex}"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

const cache = new Map<string, Promise<string>>();

/** A tiny blurred version of a local photo for placeholder="blur". */
export function blurDataUrl(src: string, tone: SiteTone): Promise<string> {
  const key = `${src}:${tone}`;
  let hit = cache.get(key);
  if (!hit) {
    hit = (async () => {
      try {
        const { default: sharp } = await import("sharp");
        const buf = await sharp(path.join(PUBLIC_DIR, src)).resize(16).webp({ quality: 40 }).toBuffer();
        return `data:image/webp;base64,${buf.toString("base64")}`;
      } catch {
        return colourPlaceholder(TONE_HEX[tone]);
      }
    })();
    cache.set(key, hit);
  }
  return hit;
}

/** next/image cannot optimise from a private address (the local Supabase): those covers load as they are. */
export function isPrivateImageHost(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || hostname.endsWith(".localhost") || /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(hostname);
  } catch {
    return false;
  }
}
