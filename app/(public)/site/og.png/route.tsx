import { ogImage } from "@/lib/site/og";

// The website's default link preview (/site/og.png; pages without their own image, lib/site/metadata.ts).
export const revalidate = 86400;

export function GET() {
  return ogImage({
    title: "Your exchange in Munich starts here.",
    kicker: "ESN MESA München",
    footer: "Events, ESNcard and people from all over the world",
    bg: "#2E3192",
    fg: "#FFFFFF",
  });
}
