// A QR code as one SVG path (tests/unit/qr.test.ts): drawn by React with the
// rest of the page, on the server too. Before 2026-12-25 it was painted on a
// <canvas> after loading – on production nothing appeared, and the error was
// swallowed.
import QRCode from "qrcode";

/** Empty modules around the code; scanners want at least two on a white page. */
export const QUIET_ZONE = 2;

export interface QrShape {
  /** Modules per side, with the quiet zone: the SVG's viewBox. */
  size: number;
  /** One "M x y h n v 1 h -n z" per run of dark modules. */
  path: string;
}

export function qrShape(text: string): QrShape {
  const { size, data } = QRCode.create(text, { errorCorrectionLevel: "M" }).modules;
  let path = "";
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!data[y * size + x]) continue;
      const from = x;
      while (x + 1 < size && data[y * size + x + 1]) x++;
      const n = x - from + 1;
      path += `M${from + QUIET_ZONE} ${y + QUIET_ZONE}h${n}v1h-${n}z`;
    }
  }
  return { size: size + 2 * QUIET_ZONE, path };
}

/** The same code as an SVG file. */
export function qrSvg(shape: QrShape, pixels: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pixels}" height="${pixels}" viewBox="0 0 ${shape.size} ${shape.size}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${shape.size}v${shape.size}H0z"/><path fill="#000" d="${shape.path}"/></svg>`;
}
