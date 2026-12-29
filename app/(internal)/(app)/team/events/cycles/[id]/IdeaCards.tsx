"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui";
import { plural } from "@/lib/plural";
import { CategoryBadge } from "@/components/Sorting";
import { DescriptionPeek } from "@/components/DescriptionPeek";
import { DateTile } from "@/components/DateTile";
import { earlierEvents } from "@/lib/inspiration";
import { usePastEvents } from "@/components/useBackground";
import { IdeaOtherForm, IdeaPanel, partnersLine, type PlanContext, type PlanIdea } from "./EventPanels";

/** The month's open ideas as cards (the Ideas tab); accepting one opens the Schedule's panel. */
export function IdeaCards({ ideas, canEdit, ...plan }: Omit<PlanContext, "earlier"> & { ideas: PlanIdea[]; canEdit: boolean }) {
  const past = usePastEvents(canEdit);
  const earlier = useMemo(() => (past ? earlierEvents(past, plan.formats) : []), [past, plan.formats]);
  const [open, setOpen] = useState<PlanIdea | null>(null);
  const ctx: PlanContext = { ...plan, earlier };
  return (
    <>
      {ideas.map((i) => (
        <IdeaCard key={i.id} idea={i} ctx={ctx} canEdit={canEdit} alike={i.formatId ? ideas.filter((x) => x.formatId === i.formatId).length - 1 : 0} onAccept={() => setOpen(i)} />
      ))}
      {open && <IdeaPanel key={open.id} ctx={ctx} idea={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function IdeaCard({ idea, ctx, canEdit, alike, onAccept }: { idea: PlanIdea; ctx: PlanContext; canEdit: boolean; /** Other open ideas of the same series this month. */ alike: number; onAccept: () => void }) {
  const { categories, formats, events } = ctx;
  const [mode, setMode] = useState<"merge" | "reject" | "move" | null>(null);
  const format = formats.find((f) => f.id === idea.formatId);
  const planned = idea.formatId ? events.filter((e) => e.formatId === idea.formatId) : [];

  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-gray-200 bg-white p-4" data-testid={`idea-${idea.title}`}>
      <div className="flex gap-3">
        <DateTile iso={`${idea.date}T12:00:00Z`} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-gray-600">by {idea.proposer}</p>
          <p className="font-semibold leading-snug text-gray-900">{idea.title}</p>
          <span className="sr-only">{idea.date}</span>
        </div>
      </div>
      <p className="flex flex-wrap gap-1.5 text-xs">
        {idea.ocs > 1 && <span className="rounded-md bg-gray-100 px-2 py-0.5 text-gray-700">{idea.ocs} OCs</span>}
        <span className="rounded-md bg-gray-100 px-2 py-0.5 text-gray-700">{plural(idea.helpers, "helper")}</span>
        <span className={idea.wantsToOc ? "rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-800" : "rounded-md bg-gray-100 px-2 py-0.5 text-gray-500"}>{idea.wantsToOc ? "wants to OC" : "not OC"}</span>
      </p>
      {idea.partners.length > 0 && <p className="text-xs text-gray-600">With: {partnersLine(idea.partners)}</p>}
      {(idea.categoryId || format) && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-gray-600">
          <CategoryBadge category={categories.find((c) => c.id === idea.categoryId)} />
          {format && <span>a run of {format.name}</span>}
        </div>
      )}
      {planned.length > 0 && (
        <p className="text-xs text-amber-800" data-testid="format-planned">
          {format?.name ?? "This series"} is planned already: {planned.map((e) => e.startsLabel).join(", ")}
        </p>
      )}
      {alike > 0 && <p className="text-xs text-esn-dark">{plural(alike, "more idea")} for {format?.name ?? "this series"} this month – merge them?</p>}
      {idea.pitch && <p className="line-clamp-6 whitespace-pre-line text-sm text-gray-700">{idea.pitch}</p>}
      {format && <DescriptionPeek className="self-start" formatId={format.id} title={format.name} />}
      {canEdit && !mode && (
        <div className="mt-auto flex flex-wrap gap-1 border-t border-gray-100 pt-3">
          <Button size="sm" onClick={onAccept}>
            Accept
          </Button>
          <Button size="sm" variant="outline" onClick={() => setMode("merge")} disabled={!events.length}>
            Merge
          </Button>
          <Button size="sm" variant="outline" onClick={() => setMode("move")}>
            Move
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setMode("reject")}>
            Reject
          </Button>
        </div>
      )}
      {mode && <IdeaOtherForm idea={idea} mode={mode} events={events} onCancel={() => setMode(null)} />}
    </div>
  );
}
