import type { Metadata } from "next";
import { SlidesWindow } from "@/components/academy/Presentation";
import { slideLinks } from "@/lib/academy/slideLinks";

export const metadata: Metadata = { title: "Operation MESA" };

// Presentation mode: the slides only, covering the page – for the projector.
export default async function SlidesPage() {
  return <SlidesWindow links={await slideLinks()} />;
}
