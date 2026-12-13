import type { Metadata } from "next";
import { LegalText } from "@/components/site/LegalText";
import { SATZUNG_MD } from "@/content/site/legal";
import { pageMetadata } from "@/lib/site/metadata";

export const revalidate = 900;

export const metadata: Metadata = pageMetadata({ title: "Satzung", description: "Satzung der Münchner Erasmus Studenten Assoziation (MESA) e.V. (statutes, German).", path: "/satzung" });

// Verbatim from the current site (content/site/legal.ts).
export default function SatzungPage() {
  return <LegalText title="Satzung" md={SATZUNG_MD} />;
}
