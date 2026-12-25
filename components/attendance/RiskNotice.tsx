import { ShieldAlert } from "lucide-react";

/** The event's risk notice as the organisers see it (written in the description, shown to participants when they sign in). */
export function RiskNotice({ text }: { text: string }) {
  return (
    <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900" data-testid="risk-notice">
      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-xs font-semibold">Risk notice</p>
        <p className="break-words text-sm whitespace-pre-line">{text}</p>
      </div>
    </div>
  );
}
