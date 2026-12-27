"use client";

import { useState } from "react";
import { ActionButton } from "@/components/ActionButton";
import { copyWorkspaceMaterial } from "@/app/actions/playbook";

export function CopyFiles({ eventId, from, copied, hasPlan }: { eventId: string; from: string; copied: boolean; hasPlan: boolean }) {
  const [include, setInclude] = useState(false);
  return (
    <>
      {hasPlan && (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-esn" checked={include} onChange={(e) => setInclude(e.target.checked)} />
          Include plan and handover
        </label>
      )}
      <ActionButton
        action={copyWorkspaceMaterial}
        input={{ event_id: eventId, from_event_id: from, with_plan: hasPlan && include }}
        variant="outline"
        done="Copying files to Drive. The list will update shortly."
      >
        {copied ? "Copy missing files to Drive" : "Copy files to Drive"}
      </ActionButton>
    </>
  );
}
