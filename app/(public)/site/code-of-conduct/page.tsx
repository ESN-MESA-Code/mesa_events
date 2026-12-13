import type { Metadata } from "next";
import { PageHero, Pending } from "@/components/site/ui";
import { CODE_OF_CONDUCT } from "@/content/site/pages";
import { pageMetadata } from "@/lib/site/metadata";

export const revalidate = 900;

export const metadata: Metadata = pageMetadata({ title: CODE_OF_CONDUCT.title, description: "The Code of Conduct of ESN MESA München.", path: "/code-of-conduct", index: false });

export default function CodeOfConductPage() {
  return (
    <>
      <PageHero title={CODE_OF_CONDUCT.title} colour="blue" />
      <div className="site-container py-14 sm:py-20">
        <Pending>{CODE_OF_CONDUCT.placeholder}</Pending>
      </div>
    </>
  );
}
