"use client";

import { useOptimistic } from "react";
import { Button } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { respondIdeaPartner } from "@/app/actions/planning";
import { cn } from "@/lib/utils";

/** Yes or no to running an idea with someone; the answer shows at once. */
export function PartnerAnswer({ ideaId, title, role, status: saved }: { ideaId: string; title: string; role: "oc" | "helper"; status: "invited" | "accepted" | "declined" }) {
  const { run, pending, error } = useAction();
  const [status, setStatus] = useOptimistic(saved);
  const answer = (accept: boolean) =>
    run(respondIdeaPartner, { idea_id: ideaId, accept }, undefined, accept ? `You're on ${title} as ${role === "oc" ? "co-OC" : "helper"}.` : "Answer sent.", () => setStatus(accept ? "accepted" : "declined"));
  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
      {status !== "invited" && <span className={cn("text-xs font-semibold", status === "accepted" ? "text-emerald-700" : "text-red-700")}>{status === "accepted" ? "You said yes" : "You said no"}</span>}
      {status !== "accepted" && (
        <Button type="button" size="sm" disabled={pending} onClick={() => answer(true)}>
          Yes, I&apos;m in
        </Button>
      )}
      {status !== "declined" && (
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => answer(false)}>
          {status === "accepted" ? "Step back" : "No, thanks"}
        </Button>
      )}
      {error && (
        <span role="alert" className="text-xs text-red-600">
          {error}
        </span>
      )}
    </div>
  );
}
