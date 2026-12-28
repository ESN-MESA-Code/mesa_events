// What Google refuses, for the fakes (2026-12-26): the real API answers 400 to
// these, which the fakes used to accept – so a test or the demo finds them
// before production does. From the Chat and Calendar API references (discovery
// documents of December 2026); not complete, only what the app sends.
import type { ChatPost } from "@/lib/chatMarkup";
import type { CalendarEntryBody, CalendarLabel, StatusContent } from "@/lib/google/types";

const MESSAGE_BYTES = 32_000;
const refuse = (why: string): never => {
  throw new Error(`Fake Google: the real API would refuse this (400): ${why}`);
};

export function checkSpaceName(name: string) {
  if (!name.trim()) refuse("a space needs a display name");
  if (name.length > 128) refuse(`the display name has ${name.length} characters, at most 128`);
}

export function checkSpaceDetails(d: { description: string; guidelines: string }) {
  if (d.description.length > 4096) refuse("the space description is longer than 4,096 characters");
  if (d.guidelines.length > 5000) refuse("the space guidelines are longer than 5,000 characters");
}

export function checkMessage(text: string, id?: string) {
  if (!text.trim()) refuse("an empty message");
  if (Buffer.byteLength(text) > MESSAGE_BYTES) refuse("the message is larger than 32,000 bytes");
  if (id !== undefined && !/^client-[a-z0-9-]{1,56}$/.test(id)) refuse(`message id "${id}"`);
  // Everything in <…> is a mention or a link; anything else was typed text that should have been escaped.
  for (const [, inside] of text.matchAll(/<((?:users|https?:)[^>\n]*)>/g)) {
    if (inside!.startsWith("users/")) {
      if (!/^users\/(all|[^\s@<>|]+@[^\s@<>|]+)$/.test(inside!)) refuse(`mention <${inside}>`);
    } else if (!/^https?:\/\/[^\s|]+(\|[^|]+)?$/.test(inside!)) refuse(`link <${inside}>`);
  }
}

/** A message's buttons (accessory widgets). */
export function checkPost(post: string | ChatPost) {
  if (typeof post === "string") return;
  for (const b of post.buttons) {
    if (!b.label.trim()) refuse("a button needs text");
    if (!/^https?:\/\/\S+$/.test(b.url)) refuse(`button "${b.label}" needs a web address`);
  }
}

type Json = Record<string, unknown>;
const isButtonType = (v: unknown) => v === undefined || ["OUTLINED", "FILLED", "FILLED_TONAL", "BORDERLESS"].includes(v as string);
const isText = (v: unknown): v is string => typeof v === "string" && !!v.trim();

/** A Cards v2 card with the widgets the status card uses. */
export function checkCard({ card, fallback }: Pick<StatusContent, "card" | "fallback">) {
  if (!isText(fallback)) refuse("a card without fallback text (the notification would be empty)");
  const c = card as { header?: { title?: unknown }; sections?: { widgets?: Json[] }[] };
  if (c.header && !isText(c.header.title)) refuse("a card header needs a title");
  if (!c.sections?.length) refuse("a card needs a section");
  for (const s of c.sections!) {
    if (!s.widgets?.length) refuse("a card section needs a widget");
    for (const w of s.widgets!) {
      const kind = Object.keys(w).filter((k) => k !== "horizontalAlignment");
      if (kind.length !== 1) refuse(`a widget has exactly one kind, not ${kind.join(", ") || "none"}`);
      const body = w[kind[0]!] as Json;
      if (kind[0] === "decoratedText") {
        if (!isText(body.text)) refuse("decoratedText needs text");
        const icon = (body.startIcon as { materialIcon?: { name?: string } } | undefined)?.materialIcon?.name;
        if (icon !== undefined && !/^[a-z0-9_]+$/.test(icon)) refuse(`icon "${icon}"`);
        const url = (body.button as { onClick?: { openLink?: { url?: string } } } | undefined)?.onClick?.openLink?.url;
        if (body.button && !/^https?:\/\/\S+$/.test(url ?? "")) refuse("a button in decoratedText needs a web address");
      } else if (kind[0] === "buttonList") {
        const buttons = body.buttons as { text?: unknown; type?: unknown; onClick?: { openLink?: { url?: string } } }[] | undefined;
        if (!buttons?.length) refuse("a buttonList needs buttons");
        for (const b of buttons!) {
          if (!isButtonType(b.type)) refuse(`button type "${b.type}"`);
          if (!isText(b.text)) refuse("a button needs text");
          if (!/^https?:\/\/\S+$/.test(b.onClick?.openLink?.url ?? "")) refuse(`button "${b.text}" needs a web address`);
        }
      } else if (kind[0] === "textParagraph") {
        if (!isText(body.text)) refuse("textParagraph needs text");
      } else refuse(`widget "${kind[0]}"`);
    }
  }
  if (Buffer.byteLength(JSON.stringify(card)) > MESSAGE_BYTES) refuse("the card is larger than 32,000 bytes");
}

export function checkLabels(labels: CalendarLabel[]) {
  for (const l of labels) {
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(l.id)) refuse(`label id "${l.id}" is not a UUID`);
    if (l.name.length > 50) refuse("a label name has at most 50 characters");
    if (!/^#[0-9a-f]{6}$/i.test(l.color)) refuse(`label colour "${l.color}"`);
  }
  if (new Set(labels.map((l) => l.id)).size !== labels.length) refuse("two labels with one id");
}

export function checkEntry(id: string, body: CalendarEntryBody, labels: CalendarLabel[]) {
  if (!/^[a-v0-9]{5,1024}$/.test(id)) refuse(`entry id "${id}"`);
  const [start, end] = [Date.parse(body.start.dateTime), Date.parse(body.end.dateTime)];
  if (!(start <= end)) refuse("the entry ends before it starts");
  if (!/^https?:\/\//.test(body.source.url)) refuse(`source address "${body.source.url}"`);
  if (!labels.some((l) => l.id === body.eventLabelId)) refuse(`the calendar has no label ${body.eventLabelId}`);
}
