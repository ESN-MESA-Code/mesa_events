// Sugar Board (M1): send, moderate, react, report. The database decides who
// may do what and keeps anonymous authors to itself (migration
// 20261213000200); here the drawing is sanitised to its canonical form
// (lib/sugar/svg.ts) and errors get friendly messages. All need the
// `appreciation` feature (lib/features.ts).
import { isBoard } from "@/lib/roles";
import { z } from "zod";
import { ActionError, dbError, defineAction, forbidden, PAGES, uuid, type ActionContext } from "@/lib/actions/core";
import { featureEnabledInDb, featureOverride } from "@/lib/features";
import { sanitizeSugarSvg, MAX_SVG_BYTES } from "@/lib/sugar/svg";
import { SUGAR_REACTIONS, SUGAR_TEAMS } from "@/lib/sugar/load";

const team = z.enum(SUGAR_TEAMS);

async function requireAppreciation(ctx: ActionContext): Promise<void> {
  const on = featureOverride("appreciation") ?? (await featureEnabledInDb(ctx.supabase, "appreciation"));
  if (!on) throw forbidden("Sugar is not switched on yet.");
}

/** Database errors of the sugar RPCs as messages for people (rate limits keep theirs). */
function sugarError(error: { code?: string; message: string } | null): void {
  if (!error) return;
  if (error.code === "MS429" || error.code === "MS430" || error.code === "22023") throw new ActionError("failed", error.message);
  dbError(error);
}

const SUGAR_PAGES = [PAGES.sugar, PAGES.home] as const;

/** Sends a note to a member or a team; returns its id. */
export const sendSugar = defineAction(
  z.object({
    to: z.discriminatedUnion("kind", [z.object({ kind: z.literal("member"), id: uuid }), z.object({ kind: z.literal("team"), id: team })]),
    message: z.string().trim().min(1, "Write a few words").max(500, "Keep it to 500 characters"),
    isPublic: z.boolean().default(true),
    anonymous: z.boolean().default(false),
    eventId: uuid.nullish(),
    drawingSvg: z.string().max(MAX_SVG_BYTES).nullish(),
    drawingAlt: z.string().trim().max(120).nullish(),
  }),
  async (ctx, i) => {
    await requireAppreciation(ctx);
    if (i.to.kind === "member" && i.to.id === ctx.viewer.id) throw new ActionError("failed", "You cannot send sugar to yourself.");
    let drawing: string | null = null;
    if (i.drawingSvg) {
      const clean = sanitizeSugarSvg(i.drawingSvg);
      if (!clean.ok) throw new ActionError("failed", clean.message);
      drawing = clean.svg;
    }
    const { data, error } = await ctx.supabase.rpc("send_sugar", {
      message: i.message,
      recipient_member: i.to.kind === "member" ? i.to.id : undefined,
      recipient_team: i.to.kind === "team" ? i.to.id : undefined,
      is_public: i.isPublic,
      anonymous: i.anonymous,
      event: i.eventId ?? undefined,
      drawing: drawing ?? undefined,
      drawing_alt: drawing && i.drawingAlt ? i.drawingAlt : undefined,
    });
    sugarError(error);
    return data as string;
  },
  { revalidate: SUGAR_PAGES }
);

const noteInput = z.object({ noteId: uuid });

/** The recipient (or a team member) hides a note from the board. */
export const hideSugar = defineAction(noteInput, async (ctx, i) => {
  await requireAppreciation(ctx);
  sugarError((await ctx.supabase.rpc("sugar_hide", { note: i.noteId })).error);
}, { revalidate: SUGAR_PAGES });

/** Approves a pending note (anonymous public note: the recipient; participant note: the event's OC, Board/HR). */
export const approveSugar = defineAction(noteInput, async (ctx, i) => {
  await requireAppreciation(ctx);
  sugarError((await ctx.supabase.rpc("sugar_approve", { note: i.noteId })).error);
}, { revalidate: [...SUGAR_PAGES, PAGES.adminSugar] });

/** Declines a pending note (it stays hidden). */
export const declineSugar = defineAction(noteInput, async (ctx, i) => {
  await requireAppreciation(ctx);
  sugarError((await ctx.supabase.rpc("sugar_decline", { note: i.noteId })).error);
}, { revalidate: [...SUGAR_PAGES, PAGES.adminSugar] });

/** The author deletes their own note within 24 hours. */
export const deleteOwnSugar = defineAction(noteInput, async (ctx, i) => {
  await requireAppreciation(ctx);
  sugarError((await ctx.supabase.rpc("sugar_delete_own", { note: i.noteId })).error);
}, { revalidate: SUGAR_PAGES });

/** Toggles a reaction; returns whether it is on now. */
export const toggleSugarReaction = defineAction(
  z.object({ noteId: uuid, kind: z.enum(SUGAR_REACTIONS) }),
  async (ctx, i) => {
    await requireAppreciation(ctx);
    const { data, error } = await ctx.supabase.rpc("sugar_react_toggle", { note: i.noteId, kind: i.kind });
    sugarError(error);
    return data === true;
  },
  // The board's pages render the counts on the server: refresh them, or a reload showed the old count (round 2026-12-19).
  { revalidate: SUGAR_PAGES }
);

/** Reports a note: it leaves the board until Board/HR decide. */
export const reportSugar = defineAction(z.object({ noteId: uuid, reason: z.string().trim().max(300).default("") }), async (ctx, i) => {
  await requireAppreciation(ctx);
  sugarError((await ctx.supabase.rpc("sugar_report", { note: i.noteId, reason: i.reason })).error);
}, { revalidate: [...SUGAR_PAGES, PAGES.adminSugar] });

/** Board/HR: keep a reported note (back as it was) or remove it. */
export const resolveSugarReport = defineAction(z.object({ noteId: uuid, decision: z.enum(["keep", "remove"]) }), async (ctx, i) => {
  await requireAppreciation(ctx);
  if (!isBoard(ctx.viewer.roles) && !ctx.viewer.roles.includes("hr")) throw forbidden("Only Board and HR resolve reports.");
  sugarError((await ctx.supabase.rpc("sugar_resolve_report", { note: i.noteId, decision: i.decision })).error);
}, { revalidate: [...SUGAR_PAGES, PAGES.adminSugar] });

/** The viewer opened a board: its notes are no longer unread ('me' or a team they are on). */
export const markSugarSeen = defineAction(z.object({ board: z.union([z.literal("me"), team]).default("me") }), async (ctx, i) => {
  await requireAppreciation(ctx);
  sugarError((await ctx.supabase.rpc("sugar_mark_seen", { board_name: i.board })).error);
}, { revalidate: [] });
