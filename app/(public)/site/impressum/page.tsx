import type { Metadata } from "next";
import { LegalText } from "@/components/site/LegalText";
import { IMPRESSUM_MD } from "@/content/site/legal";
import { pageMetadata } from "@/lib/site/metadata";

export const revalidate = 900;

export const metadata: Metadata = pageMetadata({ title: "Impressum", description: "Impressum der Münchner Erasmus Studenten Assoziation (MESA) e.V.", path: "/impressum" });

// Verbatim from the current site (content/site/legal.ts).
export default function ImpressumPage() {
  return <LegalText title="Impressum" md={IMPRESSUM_MD} />;
}
