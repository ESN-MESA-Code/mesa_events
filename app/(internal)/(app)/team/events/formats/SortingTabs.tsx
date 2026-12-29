"use client";

import { Repeat, Tags } from "lucide-react";
import { TabBar } from "@/components/TabBar";

/** Series and categories (icons are client-side). */
export function SortingTabs({ current }: { current: "series" | "categories" }) {
  return (
    <TabBar
      label="Categories and series"
      testId="sorting-tabs"
      tabs={[
        { href: "/team/events/formats", label: "Series", active: current === "series", icon: Repeat },
        { href: "/team/events/formats?tab=categories", label: "Categories", active: current === "categories", icon: Tags },
      ]}
    />
  );
}
