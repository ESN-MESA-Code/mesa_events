import Link from "@/components/Link";
import { ExternalLink, FolderOpen, MessageSquare, type LucideIcon } from "lucide-react";
import { requestChatSpace } from "@/app/actions/roster";
import { ActionButton } from "@/components/ActionButton";
import { buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";
import { chatLink, driveLink, type EventLink, type EventLinksInput } from "@/lib/eventLinks";

function Entry({ link, label, icon: Icon, testId }: { link: Exclude<EventLink, { state: "create" }>; label: string; icon: LucideIcon; testId: string }) {
  if (link.state === "open") {
    return (
      <a href={link.href} target="_blank" rel="noopener noreferrer" title={link.title} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "max-sm:min-h-11 max-sm:flex-1")} data-testid={testId}>
        <Icon className="h-4 w-4 shrink-0 text-esn" aria-hidden="true" /> {label}
        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-gray-500" aria-hidden="true" />
        <span className="sr-only">(opens in a new tab)</span>
      </a>
    );
  }
  const body = (
    <>
      <Icon className="h-4 w-4 shrink-0 text-gray-500" aria-hidden="true" /> {link.text}
    </>
  );
  const look = "inline-flex min-h-8 items-center gap-1.5 text-xs text-gray-600";
  return link.href ? (
    <Link href={link.href} title={link.title} className={cn(look, "font-medium text-esn hover:underline max-sm:min-h-11")} data-testid={testId}>
      {body}
    </Link>
  ) : (
    <span className={look} data-testid={testId}>
      {body}
    </span>
  );
}

/** The Chat space and the Drive folder, on every tab of the event, for its team and the teams (2026-12-29). */
export function EventLinks(input: EventLinksInput) {
  const chat = chatLink(input);
  const drive = driveLink(input);
  if (!chat && !drive) return null;
  return (
    <div id="chat-space" className="flex scroll-mt-4 flex-wrap items-center gap-x-3 gap-y-1.5 sm:max-w-[45%] sm:justify-end sm:gap-x-2 sm:self-center" data-testid="event-links">
      {chat?.state === "create" ? (
        <ActionButton action={requestChatSpace} input={{ event_id: input.id }} variant="outline" size="sm" done="The Chat space is being created.">
          <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" /> Create Chat space
        </ActionButton>
      ) : (
        chat && <Entry link={chat} label="Chat space" icon={MessageSquare} testId="event-chat" />
      )}
      {drive && drive.state !== "create" && <Entry link={drive} label="Drive folder" icon={FolderOpen} testId="event-drive" />}
    </div>
  );
}
