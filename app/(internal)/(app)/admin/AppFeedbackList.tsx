// Feedback on the app (round 2026-12-20) for IT: who sent it, their
// positions when they sent it, the page they were on and the message; open
// ones first, handled ones folded below. Server component.
import Link from "@/components/Link";
import { Bug, ExternalLink, Lightbulb, MessageSquarePlus } from "lucide-react";
import { Badge, Card, CardContent, CardHeader, CardTitle, EmptyState } from "@/components/ui";
import { ActionButton } from "@/components/ActionButton";
import { checkAppFeedback } from "@/app/actions/appFeedback";
import { ROLE_LABELS, type AppRole } from "@/lib/roles";
import { formatDateTime } from "@/lib/dates";

interface Item {
  id: string;
  kind: string;
  message: string;
  page: string;
  roles: string[];
  created_at: string;
  done_at: string | null;
  done_by: string | null;
  profile: { full_name: string; email: string } | null;
}

function Row({ f }: { f: Item }) {
  const position = f.roles.length ? f.roles.map((r) => ROLE_LABELS[r as AppRole] ?? r).join(" · ") : "Member";
  return (
    <li className="space-y-2 py-4 first:pt-0 last:pb-0" data-testid="app-feedback-item">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {f.kind === "problem" ? (
          <Badge tone="red">
            <Bug className="h-3 w-3" aria-hidden="true" />
            Problem
          </Badge>
        ) : (
          <Badge tone="blue">
            <Lightbulb className="h-3 w-3" aria-hidden="true" />
            Idea
          </Badge>
        )}
        <span className="font-semibold text-gray-900" data-testid="app-feedback-name">
          {f.profile?.full_name ?? "Former member"}
        </span>
        <span className="text-sm text-gray-500" data-testid="app-feedback-position">
          {position}
        </span>
        <span className="ml-auto text-xs tabular-nums text-gray-500">{formatDateTime(f.created_at)}</span>
      </div>
      <p className="whitespace-pre-line break-words text-sm text-gray-800" data-testid="app-feedback-text">
        {f.message}
      </p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
        {f.page ? (
          <Link href={f.page} className="inline-flex max-w-full items-center gap-1 rounded-md bg-gray-100 px-2 py-1 font-mono text-gray-700 hover:bg-gray-200" data-testid="app-feedback-page">
            <span className="truncate">{f.page}</span>
            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
          </Link>
        ) : (
          <span className="text-gray-400">No page</span>
        )}
        {f.profile?.email && (
          <a href={`mailto:${f.profile.email}`} className="text-esn hover:underline">
            {f.profile.email}
          </a>
        )}
        <span className="ml-auto">
          {f.done_at ? (
            <span className="inline-flex items-center gap-2 text-gray-500">
              Done {formatDateTime(f.done_at)}
              {f.done_by ? ` by ${f.done_by}` : ""}
              <ActionButton action={checkAppFeedback} input={{ feedback_id: f.id, done: false }} variant="ghost" size="sm" done="Reopened.">
                Reopen
              </ActionButton>
            </span>
          ) : (
            <ActionButton action={checkAppFeedback} input={{ feedback_id: f.id, done: true }} variant="outline" size="sm" done="Marked as done.">
              Mark as done
            </ActionButton>
          )}
        </span>
      </div>
    </li>
  );
}

export function AppFeedbackList({ items }: { items: Item[] }) {
  const open = items.filter((f) => !f.done_at);
  const done = items.filter((f) => f.done_at);
  return (
    <Card id="feedback" className="scroll-mt-6" data-testid="app-feedback">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Feedback on the app
          {open.length > 0 && <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-esn px-1.5 text-xs font-bold text-white">{open.length}</span>}
        </CardTitle>
        <span className="text-sm text-gray-500">From the Feedback button in the header</span>
      </CardHeader>
      <CardContent>
        {!open.length ? (
          <EmptyState icon={MessageSquarePlus} title="Nothing new">
            Ideas and problems members send show up here, with their name, position and the page they were on.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-gray-100">
            {open.map((f) => (
              <Row key={f.id} f={f} />
            ))}
          </ul>
        )}
        {done.length > 0 && (
          <details className="mt-4 border-t border-gray-100 pt-3">
            <summary className="cursor-pointer text-sm font-semibold text-esn">Handled ({done.length})</summary>
            <ul className="mt-3 divide-y divide-gray-100 opacity-80">
              {done.map((f) => (
                <Row key={f.id} f={f} />
              ))}
            </ul>
          </details>
        )}
      </CardContent>
    </Card>
  );
}
