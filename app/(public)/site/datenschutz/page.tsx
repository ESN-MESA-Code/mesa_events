import type { Metadata } from "next";
import { LegalText } from "@/components/site/LegalText";
import { Pending } from "@/components/site/ui";
import { DATENSCHUTZ_MD } from "@/content/site/legal";
import { pageMetadata } from "@/lib/site/metadata";

export const revalidate = 900;

export const metadata: Metadata = pageMetadata({ title: "Datenschutzerklärung", description: "Datenschutzerklärung der Münchner Erasmus Studenten Assoziation (MESA) e.V.", path: "/datenschutz" });

// Verbatim from the current site (content/site/legal.ts), pending a board review.
export default function DatenschutzPage() {
  return (
    <LegalText
      title="Datenschutzerklärung"
      md={DATENSCHUTZ_MD}
      notice={
        // TODO(content): board/legal review – Privacy Shield reference, the new data flows (attendee key, public notes), no cookies or analytics.
        <Pending>Hinweis: Dieser Text wird derzeit vom Vorstand überarbeitet (neue Website, keine Cookies). / This privacy policy is being reviewed by the board.</Pending>
      }
    />
  );
}
