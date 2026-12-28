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
import { postAsText, type ChatPost } from "@/lib/chatMarkup";
import {
  SPACE_DESCRIPTION_MAX,
  SPACE_GUIDELINES_MAX,
  type ChatClient,
  type ChatSpace,
  type PostedAs,
  type PostOptions,
  type StatusContent,
} from "@/lib/google/types";

const API = "https://chat.googleapis.com/v1";
export const CHAT_SCOPES = [
  "https://www.googleapis.com/auth/chat.spaces",
  "https://www.googleapis.com/auth/chat.memberships",
  "https://www.googleapis.com/auth/chat.messages",
];

/**
 * The status is a card and messages have buttons (unless GOOGLE_CHAT_CARDS=off).
 * Google lets only the Chat app itself send either (as a user: Developer
 * Preview only), so the app joins the space – that needs this scope delegated
 * as well – and posts with its own token, which needs no delegation. Where
 * Google refuses that, the bot user posts the same as text with links.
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

/** Google says no (not delegated, not in the space, not found) – unlike an outage or a rate limit, which a retry may solve. */
const refused = (err: unknown) => /failed \((400|401|403|404)\)/.test(err instanceof Error ? err.message : String(err));

export class GoogleChatClient implements ChatClient {
  /** Whether the Chat app is in a space; asked once per client. */
  private appSpaces = new Map<string, boolean>();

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

  /** Lets the Chat app into the space; false where it may not or cards are off. */
  private async appJoins(space: string): Promise<boolean> {
    if (!this.opts.cards) return false;
    const known = this.appSpaces.get(space);
    if (known !== undefined) return known;
    let joined = true;
    try {
      // 409: the app is in the space already.
      await this.call("POST", `${space}/members`, { member: { name: "users/app", type: "BOT" } }, [409], "membership");
    } catch (err) {
      if (!refused(err)) throw err;
      joined = false;
      console.warn(`Chat app cannot post in ${space}, text instead: ${err instanceof Error ? err.message.slice(0, 300) : err}`);
    }
    this.appSpaces.set(space, joined);
    return joined;
  }

  /** The Chat app may mention people only by their id, not by email. Null when somebody is not in the space. */
  private async mentionsById(space: string, text: string): Promise<string | null> {
    let out = text;
    for (const email of new Set([...text.matchAll(/<users\/([^>\s]+@[^>\s]+)>/g)].map((m) => m[1]!))) {
      const res = await this.call("GET", `${space}/members/${encodeURIComponent(email)}`, undefined, [403, 404]);
      const id = res.ok ? ((await res.json()) as { member?: { name?: string } }).member?.name : undefined;
      if (!id) return null;
      out = out.replaceAll(`<users/${email}>`, `<${id}>`);
    }
    return out;
  }

  /** The thread a message is in; null when the message is gone. */
  private async threadOf(messageName: string): Promise<string | null> {
    const res = await this.call("GET", messageName, undefined, [403, 404]);
    return res.ok ? (((await res.json()) as { thread?: { name?: string } }).thread?.name ?? null) : null;
  }

  async postMessage(space: string, post: string | ChatPost, messageId: string, { replyTo }: PostOptions = {}) {
    const id = chatMessageId(messageId);
    const thread = replyTo ? await this.threadOf(replyTo) : null;
    const path = `${space}/messages?messageId=${id}${thread ? "&messageReplyOption=REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD" : ""}`;
    const where = thread ? { thread: { name: thread } } : {};
    const sent = async (res: Response) => ({ name: res.status === 409 ? `${space}/messages/${id}` : ((await res.json()) as { name: string }).name });

    if (typeof post !== "string" && post.buttons.length && (await this.appJoins(space))) {
      const text = await this.mentionsById(space, post.text);
      if (text !== null) {
        const buttons = post.buttons.map((b, i) => ({ text: b.label, type: i ? "OUTLINED" : "FILLED", onClick: { openLink: { url: b.url } } }));
        return sent(await this.call("POST", path, { text, ...MARKUP, accessoryWidgets: [{ buttonList: { buttons } }], ...where }, [409], "app"));
      }
    }
    return sent(await this.call("POST", path, { text: postAsText(post), ...MARKUP, ...where }, [409]));
  }

  async updateMessage(messageName: string, text: string) {
    return (await this.call("PATCH", `${messageName}?updateMask=text`, { text, ...MARKUP }, [404])).status !== 404;
  }

  async postStatus(space: string, content: StatusContent, messageId: string): Promise<{ name: string; postedAs: PostedAs }> {
    const card = await this.upgradeStatus(space, content, messageId);
    return card ? { ...card, postedAs: "app" } : { ...(await this.postMessage(space, content.text, messageId)), postedAs: "user" };
  }

  async upgradeStatus(space: string, content: StatusContent, messageId: string) {
    if (!(await this.appJoins(space))) return null;
    const id = chatMessageId(messageId);
    const res = await this.call("POST", `${space}/messages?messageId=${id}`, { fallbackText: content.fallback, cardsV2: [{ cardId: CARD_ID, card: content.card }] }, [409], "app");
    return { name: res.status === 409 ? `${space}/messages/${id}` : ((await res.json()) as { name: string }).name };
  }

  async deleteMessage(messageName: string) {
    // Without "force" Google refuses when people replied: their replies stay.
    const res = await this.call("DELETE", messageName, undefined, [400, 403, 404, 409]);
    return res.ok || res.status === 404;
  }

  async updateStatus(messageName: string, postedAs: PostedAs, content: StatusContent) {
    if (postedAs === "user") return this.updateMessage(messageName, content.text);
    return (await this.call("PATCH", `${messageName}?updateMask=cardsV2`, { cardsV2: [{ cardId: CARD_ID, card: content.card }] }, [404], "app")).status !== 404;
  }

  async pinMessage(messageName: string) {
    // The scope chat.spaces covers pins. 409: pinned already.
    await this.call("POST", `${messageName.split("/messages/")[0]}/messagePins`, { message: messageName }, [409]);
  }

  async notify(email: string, post: string | ChatPost, messageId: string) {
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
    // The Chat app is not in the bot user's direct messages: text.
    await this.postMessage(space, postAsText(post), messageId);
  }
}
