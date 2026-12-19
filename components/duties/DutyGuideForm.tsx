"use client";

import { useState } from "react";
import { BookOpen } from "lucide-react";
import { Alert, Button, Input } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { setDutyGuide } from "@/app/actions/duties";

/**
 * HR sets the link to the office hour / Stammtisch how-to (round
 * 2026-12-19): a document HR keeps – a Google Doc in the shared Drive is
 * easiest to change and stays readable without the app. Empty removes it.
 */
export function DutyGuideForm({ url }: { url: string | null }) {
  const [value, setValue] = useState(url ?? "");
  const { run, pending, error } = useAction();
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      data-testid="duty-guide-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(setDutyGuide, { url: value.trim() }, undefined, value.trim() ? "The how-to is linked on every office hour and Stammtisch." : "Link removed.");
      }}
    >
      <label className="min-w-64 flex-1 text-sm">
        <span className="mb-1 flex items-center gap-1.5 font-medium text-gray-700">
          <BookOpen className="size-4" aria-hidden="true" /> How-to for office hours and Stammtisch
        </span>
        <Input type="url" placeholder="https://docs.google.com/document/d/…" value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <Button type="submit" size="sm" variant="outline" disabled={pending || value.trim() === (url ?? "")}>
        Save link
      </Button>
      {error && <Alert tone="error" className="w-full">{error}</Alert>}
    </form>
  );
}
