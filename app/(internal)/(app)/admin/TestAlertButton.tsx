"use client";

import { ActionButton } from "@/components/ActionButton";
import { sendTestAlert } from "@/app/actions/admin";

/** Admin → Background jobs: check that error alerts reach IT's Chat space (lib/alerts.ts). */
export function TestAlertButton({ disabled }: { disabled: boolean }) {
  return (
    <ActionButton
      action={sendTestAlert}
      input={{}}
      variant="outline"
      done={(r) => ((r as { sent: boolean }).sent ? "Test alert sent – check IT's Chat space." : "The test alert could not be sent – check ALERT_CHAT_WEBHOOK_URL.")}
      disabled={disabled}
    >
      Send test alert
    </ActionButton>
  );
}
