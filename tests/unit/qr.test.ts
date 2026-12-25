import { describe, expect, it } from "vitest";
import QRCode from "qrcode";
import { QUIET_ZONE, qrShape, qrSvg } from "@/lib/qr";

/** The dark modules a path draws, back as rows of 0/1 without the quiet zone. */
function modules(path: string, size: number) {
  const grid = Array.from({ length: size }, () => Array(size).fill(0) as number[]);
  for (const [, x, y, n] of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
    for (let i = 0; i < Number(n); i++) grid[Number(y)][Number(x) + i] = 1;
  }
  return grid;
}

describe("the QR code as a path", () => {
  const url = "https://events.esnmesa.org/event/0123456789abcdef0123456789abcdef";
  it("draws exactly the code's modules inside a quiet zone", () => {
    const { size, data } = QRCode.create(url, { errorCorrectionLevel: "M" }).modules;
    const shape = qrShape(url);
    expect(shape.size).toBe(size + 2 * QUIET_ZONE);
    const grid = modules(shape.path, shape.size);
    for (let y = 0; y < shape.size; y++) {
      for (let x = 0; x < shape.size; x++) {
        const inside = x >= QUIET_ZONE && y >= QUIET_ZONE && x < size + QUIET_ZONE && y < size + QUIET_ZONE;
        expect(grid[y][x]).toBe(inside ? Number(!!data[(y - QUIET_ZONE) * size + x - QUIET_ZONE]) : 0);
      }
    }
  });
  it("makes a complete SVG file, and throws on text no code can hold", () => {
    expect(qrSvg(qrShape(url), 500)).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="500".*<\/svg>$/);
    expect(() => qrShape("x".repeat(5000))).toThrow();
  });
});
