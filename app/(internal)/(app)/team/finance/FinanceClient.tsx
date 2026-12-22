"use client";

import { useState } from "react";
import { Button, Input } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { decidePreapproval } from "@/app/actions/handin";

export function PreapprovalDecision({ id }: { id: string }) {
  const { run, pending, error } = useAction();
  const [note, setNote] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input aria-label="Note" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} className="h-8 w-48" />
      <Button size="sm" variant="success" disabled={pending} onClick={() => run(decidePreapproval, { id, approve: true, note })}>
        Approve
      </Button>
      <Button size="sm" variant="outline" disabled={pending} onClick={() => run(decidePreapproval, { id, approve: false, note })}>
        Decline
      </Button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}
