"use client";

import { useState } from "react";
import { Check, MessageSquare, X } from "lucide-react";
import { Alert, Button, Textarea } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { reviewEventBudget } from "@/app/actions/budgets";
import type { BudgetStatus } from "@/lib/eventPlanning";

/**
 * Finance's answer to a budget (round 2026-12-19): approve, decline with
 * remarks, or open a discussion – which posts the remarks in the event's
 * Google Chat space (or to the OCs directly) so it goes on there.
 */
export function BudgetReview({
  eventId,
  status,
  big = false,
  finalSay = false,
  checkedByMe = false,
}: {
  eventId: string;
  status: BudgetStatus;
  /** A weekend trip or special event (round 2026-12-20): Finance checks, then the Treasurer (or the Board) approves – two people. */
  big?: boolean;
  /** The viewer is the Treasurer or on the Board. */
  finalSay?: boolean;
  /** The viewer checked this budget (they cannot approve it too). */
  checkedByMe?: boolean;
}) {
  const [remarks, setRemarks] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const { run, pending, error } = useAction();
  const decide = (decision: "approved" | "declined" | "discussing") => {
    setProblem(null);
    if (decision !== "approved" && !remarks.trim()) return setProblem(decision === "declined" ? "Say what should change." : "Say what you want to talk about.");
    const approvedText = big && status !== "checked" ? "Checked – the Treasurer approves it next." : "Approved – Comms can publish once the description is ready.";
    const done = { approved: approvedText, declined: "Declined – the OC sees your remarks.", discussing: "Posted in the event's Chat space." }[decision];
    run(reviewEventBudget, { event_id: eventId, decision, remarks }, () => setRemarks(""), done);
  };
  return (
    <div className="space-y-2 rounded-xl border border-gray-200 bg-gray-50 p-3" data-testid="budget-review">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
        {status === "approved" ? "Finance: change your answer" : big && status === "checked" ? "Treasurer: your approval" : big ? "Finance: check the budget" : "Finance: your answer"}
      </p>
      {big && status !== "approved" && (
        <p className="text-xs text-gray-600" data-testid="budget-two-steps">
          {status === "checked"
            ? checkedByMe
              ? "You checked it – someone else (the Treasurer or the Board) approves it."
              : finalSay
                ? "Finance has checked it. Your approval releases it."
                : "Finance has checked it – the Treasurer (or the Board) approves it."
            : "A weekend trip or special event: you check it first, then the Treasurer (or the Board) approves it."}
        </p>
      )}
      <Textarea aria-label="Remarks for the OC" rows={2} value={remarks} placeholder="Remarks (needed to decline or to discuss)" onChange={(e) => setRemarks(e.target.value)} />
      {(problem || error) && <Alert tone="error">{problem ?? error}</Alert>}
      <div className="flex flex-wrap gap-2">
        {status !== "approved" && !(big && status === "checked" && (!finalSay || checkedByMe)) && (
          <Button size="sm" variant="success" disabled={pending} onClick={() => decide("approved")} data-testid="budget-approve">
            <Check className="h-4 w-4" aria-hidden="true" /> {big && status !== "checked" ? "Checked – pass it on" : "Approve"}
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={pending} onClick={() => decide("discussing")}>
          <MessageSquare className="h-4 w-4" aria-hidden="true" /> Discuss in Chat
        </Button>
        <Button size="sm" variant="destructive" disabled={pending} onClick={() => decide("declined")}>
          <X className="h-4 w-4" aria-hidden="true" /> Decline
        </Button>
      </div>
    </div>
  );
}
