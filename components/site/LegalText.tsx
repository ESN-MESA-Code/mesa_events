import type { ReactNode } from "react";
import { markdownHtml } from "@/lib/site/markdown";
import { PageHero, Prose } from "./ui";

/** A German legal text from content/site/legal.ts in the page frame. */
export function LegalText({ title, md, notice }: { title: string; md: string; notice?: ReactNode }) {
  return (
    <>
      <PageHero title={title} colour="blue" />
      <div lang="de" className="site-container flex flex-col gap-8 py-14 sm:py-20">
        {notice}
        <Prose html={markdownHtml(md)} className="text-[16px] lg:text-[17px]" />
      </div>
    </>
  );
}
