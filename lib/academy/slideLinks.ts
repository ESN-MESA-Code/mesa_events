// The addresses the presentation shows, from the site it runs on: run it on
// the practice site and the room's first QR code leads to its practice accounts
// (/staging); anywhere else to the Academy.
import QRCode from "qrcode";
import { appBaseUrl } from "@/lib/env";
import { isStaging } from "@/lib/staging";

const qr = (url: string) => QRCode.toString(url, { type: "svg", margin: 0, color: { dark: "#303783", light: "#ffffff" } });

export async function slideLinks() {
  const siteUrl = appBaseUrl().replace(/\/+$/, "");
  const academyUrl = `${siteUrl}/academy`;
  const joinUrl = isStaging() ? `${siteUrl}/staging` : academyUrl;
  return { siteUrl, academyUrl, academyQr: await qr(academyUrl), joinUrl, joinQr: await qr(joinUrl) };
}
