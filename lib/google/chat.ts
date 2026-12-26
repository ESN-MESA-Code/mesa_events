// Google Chat API client (REST, fetch-based), used only when a service
// account is configured (GOOGLE_MODE=real). It acts as a Workspace user
// through domain-wide delegation (GOOGLE_CHAT_SUBJECT, e.g. a dedicated
// events-bot@ account), because creating spaces and adding members needs
// user authentication. Scopes to delegate: CHAT_SCOPES below.
//
// Every call is idempotent, so the jobs runner can retry safely:
// spaces are created with a requestId, messages with a client messageId,
// adding an existing member or removing a missing one is not an error.
import { accessToken, type Fetch, type ServiceAccount } from "@/lib/google/serviceAccount";
import {
  SPACE_DESCRIPTION_MAX,
  SPACE_GUIDELINES_MAX,
  type ChatClient,
  type ChatSpace,
  type PostedAs,
  type StatusContent,
} from "@/lib/google/types";

const API = "https://chat.googleapis.com/v1";
export const CHAT_SCOPES = [
  "https://www.googleapis.com/auth/chat.spaces",
  "https://www.googleapis.com/auth/chat.memberships",
  "https://www.googleapis.com/auth/chat.messages",
];

/**
 * With GOOGLE_CHAT_CARDS=on the status message is a card. Google lets only the
 * Chat app itself send cards (as a user: Developer Preview only), so the app
 * joins the space – that needs this scope delegated as well – and posts with
 * its own token, which needs no delegation.
 */
export const APP_MEMBERSHIP_SCOPE = "https://www.googleapis.com/auth/chat.memberships.app";
export const APP_SCOPE = "https://www.googleapis.com/auth/chat.bot";

/**
 * Our texts are written in Chat's own markup (*bold*, <url|text>, <users/…>).
 * Chat apps configured recently read messages as standard Markdown by default,
 * where a single line break is a space and *x* is italic – the published
 * descriptions lost their lists that way (production test 2026-12-24). So
 * every text says which markup it is.
 */
const MARKUP = { markupSyntax: "MARKUP_SYNTAX_CHAT" } as const;

const CARD_ID = "event-status";
const SPACE_NAME_MAX = 128;

/** Chat message ids: "client-" + lowercase letters, digits and hyphens, at most 63 characters. */
export function chatMessageId(key: string): string {
  const slug = key.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  return `client-${slug}`.slice(0, 63).replace(/-$/, "");
}

export function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

export class GoogleChatClient implements ChatClient {
  constructor(
    private sa: ServiceAccount,
    private subject: string,
    private fetchFn: Fetch = fetch,
    private opts: { cards?: boolean } = {}
  ) {}

  private async call(method: string, path: string, body?: unknown, okStatuses: number[] = [], auth: "user" | "app" | "membership" = "user") {
    const token =
      auth === "app"
        ? await accessToken(this.sa, [APP_SCOPE], undefined, this.fetchFn)
        : await accessToken(this.sa, auth === "membership" ? [APP_MEMBERSHIP_SCOPE] : CHAT_SCOPES, this.subject, this.fetchFn);
    const res = await this.fetchFn(`${API}/${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok && !okStatuses.includes(res.status)) {
      throw new Error(`Chat API ${method} ${path} failed (${res.status}): ${await res.text()}`);
    }
    return res;
  }

  async createSpace({ displayName, requestId }: { displayName: string; requestId: string }): Promise<ChatSpace> {
    const create = (name: string, ok: number[] = []) => this.call("POST", `spaces?requestId=${encodeURIComponent(requestId)}`, { spaceType: "SPACE", displayName: name }, ok);
    let res = await create(truncate(displayName, SPACE_NAME_MAX), [409]);
    // ALREADY_EXISTS: another space has this name (the same event planned again at the same time) – told apart by a short ending.
    if (res.status === 409) res = await create(`${truncate(displayName, SPACE_NAME_MAX - 7)} (${requestId.slice(-4)})`);
    const space = (await res.json()) as { name: string; spaceUri?: string };
    return { name: space.name, url: space.spaceUri ?? `https://mail.google.com/chat/u/0/#chat/space/${space.name.split("/")[1]}` };
  }

  async renameSpace(space: string, displayName: string) {
    // 409: another space has this name; the old name stays, the description and the messages say the new date.
    await this.call("PATCH", `${space}?updateMask=displayName`, { displayName: truncate(displayName, SPACE_NAME_MAX) }, [409]);
  }

  async updateSpaceDetails(space: string, details: { description: string; guidelines: string }) {
    await this.call("PATCH", `${space}?updateMask=spaceDetails`, {
      spaceDetails: {
        description: truncate(details.description, SPACE_DESCRIPTION_MAX),
        guidelines: truncate(details.guidelines, SPACE_GUIDELINES_MAX),
      },
    });
  }

  async addMember(space: string, email: string) {
    // 409: already a member.
    await this.call("POST", `${space}/members`, { member: { name: `users/${email}`, type: "HUMAN" } }, [409]);
  }

  async removeMember(space: string, email: string) {
    // The email itself is the alias (reference of spaces.members.delete, checked 2026-12-26). With "users/" in front
    // Google finds nobody, and the 404 below reads as "not a member": people who left stayed in the space. 404: not a member.
    await this.call("DELETE", `${space}/members/${encodeURIComponent(email)}`, undefined, [404]);
  }

  async postMessage(space: string, text: string, messageId: string) {
    const id = chatMessageId(messageId);
    const res = await this.call("POST", `${space}/messages?messageId=${id}`, { text, ...MARKUP }, [409]);
    if (res.status === 409) return { name: `${space}/messages/${id}` };
    const message = (await res.json()) as { name: string };
    return { name: message.name };
  }

  async updateMessage(messageName: string, text: string) {
    return (await this.call("PATCH", `${messageName}?updateMask=text`, { text, ...MARKUP }, [404])).status !== 404;
  }

  async postStatus(space: string, content: StatusContent, messageId: string): Promise<{ name: string; postedAs: PostedAs }> {
    if (!this.opts.cards) return { ...(await this.postMessage(space, content.text, messageId)), postedAs: "user" };
    // 409: the app is in the space already.
    await this.call("POST", `${space}/members`, { member: { name: "users/app", type: "BOT" } }, [409], "membership");
    const id = chatMessageId(messageId);
    const res = await this.call("POST", `${space}/messages?messageId=${id}`, { fallbackText: content.fallback, cardsV2: [{ cardId: CARD_ID, card: content.card }] }, [409], "app");
    if (res.status === 409) return { name: `${space}/messages/${id}`, postedAs: "app" };
    return { name: ((await res.json()) as { name: string }).name, postedAs: "app" };
  }

  async updateStatus(messageName: string, postedAs: PostedAs, content: StatusContent) {
    if (postedAs === "user") return this.updateMessage(messageName, content.text);
    return (await this.call("PATCH", `${messageName}?updateMask=cardsV2`, { cardsV2: [{ cardId: CARD_ID, card: content.card }] }, [404], "app")).status !== 404;
  }

  async pinMessage(messageName: string) {
    // The scope chat.spaces covers pins. 409: pinned already.
    await this.call("POST", `${messageName.split("/messages/")[0]}/messagePins`, { message: messageName }, [409]);
  }

  async notify(email: string, text: string, messageId: string) {
    const res = await this.call("GET", `spaces:findDirectMessage?name=${encodeURIComponent(`users/${email}`)}`, undefined, [404]);
    let space: string;
    if (res.status === 404) {
      const setup = await this.call("POST", "spaces:setup", {
        space: { spaceType: "DIRECT_MESSAGE", singleUserBotDm: false },
        memberships: [{ member: { name: `users/${email}`, type: "HUMAN" } }],
      });
      space = ((await setup.json()) as { name: string }).name;
    } else {
      space = ((await res.json()) as { name: string }).name;
    }
    await this.postMessage(space, text, messageId);
  }
}
