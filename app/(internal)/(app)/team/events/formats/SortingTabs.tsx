"use client";

import { Inbox, Repeat, Tags } from "lucide-react";
import { TabBar } from "@/components/TabBar";

/** Series, what waits to be sorted, and categories (icons are client-side). */
export function SortingTabs({ current, waiting }: { current: "series" | "sort" | "categories"; waiting: number }) {
  return (
    <TabBar
      label="Categories and series"
      testId="sorting-tabs"
      tabs={[
        { href: "/team/events/formats", label: "Series", active: current === "series", icon: Repeat },
        { href: "/team/events/formats?tab=sort", label: waiting ? `To sort (${waiting})` : "To sort", active: current === "sort", icon: Inbox },
        { href: "/team/events/formats?tab=categories", label: "Categories", active: current === "categories", icon: Tags },
      ]}
    />
  );
}
