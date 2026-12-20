import type { Metadata } from "next";
import { PresenterView } from "@/components/academy/Presentation";
import { slideLinks } from "@/lib/academy/slideLinks";

export const metadata: Metadata = { title: "Presenter view – Operation MESA" };

// The facilitator's laptop: the slides window (./screen) follows this page.
export default async function PresentPage() {
  return <PresenterView links={await slideLinks()} />;
}
