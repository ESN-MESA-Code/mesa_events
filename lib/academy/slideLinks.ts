// The addresses the presentation shows, from the site it runs on: run it on
// the practice site and the room's QR code leads there.
import QRCode from "qrcode";
import { appBaseUrl } from "@/lib/env";

export async function slideLinks() {
  const siteUrl = appBaseUrl().replace(/\/+$/, "");
  const academyUrl = `${siteUrl}/academy`;
  const academyQr = await QRCode.toString(academyUrl, { type: "svg", margin: 0, color: { dark: "#303783", light: "#ffffff" } });
  return { siteUrl, academyUrl, academyQr };
}
