// The public website's password (2026-12-21; lib/siteAccess.ts, Admin →
// Public website): only admins set it and switch it off, the database keeps
// only a salted hash, nobody else reads it, backups leave it out, and the
// proxy's reader fails closed.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SERVICE_ROLE_KEY, SUPABASE_URL, USERS, admin, anonClient, as } from "../helpers/local";
import { actionContext } from "./actionContext";
import * as A from "@/lib/actions/admin";
import { verifySitePassword } from "@/lib/siteAccess";
import { clearSiteAccessCache, siteAccessState } from "@/lib/siteAccessState";

let saved: { enabled: boolean; password_hash: string | null } | null = null;

beforeAll(async () => {
  // The proxy's reader uses the service-role client (lib/supabase/admin.ts).
  process.env.NEXT_PUBLIC_SUPABASE_URL = SUPABASE_URL;
  process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE_ROLE_KEY;
  const { data } = await admin.from("site_access").select("enabled, password_hash").eq("id", true).single();
  saved = data;
});
afterAll(async () => {
  if (saved) await admin.from("site_access").update(saved).eq("id", true);
  clearSiteAccessCache();
});

const row = async () => (await admin.from("site_access").select("enabled, password_hash, updated_by").eq("id", true).single()).data!;

describe("website password", () => {
  it("starts locked (the migration's row)", async () => {
    const { count } = await admin.from("site_access").select("id", { count: "exact", head: true });
    expect(count).toBe(1);
  });

  it("an admin sets it; only the salted hash is stored", async () => {
    const r = await A.setSitePassword(await actionContext(USERS.admin), { password: "preview-password-1" });
    expect(r.ok).toBe(true);
    const stored = await row();
    expect(stored.password_hash).toMatch(/^scrypt\$/);
    expect(stored.password_hash).not.toContain("preview-password-1");
    expect(verifySitePassword("preview-password-1", stored.password_hash)).toBe(true);
    expect(stored.updated_by).toBe(USERS.admin.email);
  });

  it("refuses a short password", async () => {
    const r = await A.setSitePassword(await actionContext(USERS.admin), { password: "short" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe("invalid_input");
  });

  it("nobody but an admin sets it or switches it off", async () => {
    const before = await row();
    for (const user of [USERS.member, USERS.board, USERS.events, USERS.comms, USERS.finance, USERS.hr]) {
      const set = await A.setSitePassword(await actionContext(user), { password: "taken-over-password" });
      expect(set.ok, user.email).toBe(false);
      if (!set.ok) expect(set.error).toBe("forbidden");
      const off = await A.setSiteProtection(await actionContext(user), { enabled: false });
      expect(off.ok, user.email).toBe(false);
    }
    // Not even past the action: RLS refuses a direct update.
    const { count } = await (await as(USERS.board)).from("site_access").update({ enabled: false }, { count: "exact" }).eq("id", true);
    expect(count ?? 0).toBe(0);
    expect(await row()).toEqual(before);
  });

  it("the flag: an admin makes the website public and locks it again", async () => {
    const ctx = await actionContext(USERS.admin);
    expect((await A.setSiteProtection(ctx, { enabled: false })).ok).toBe(true);
    expect((await row()).enabled).toBe(false);
    clearSiteAccessCache();
    expect((await siteAccessState()).enabled).toBe(false);
    expect((await A.setSiteProtection(ctx, { enabled: true })).ok).toBe(true);
    expect((await row()).enabled).toBe(true);
  });

  it("visitors and members cannot read the hash", async () => {
    const { data: anon } = await anonClient().from("site_access").select("*");
    expect(anon ?? []).toEqual([]);
    const { data: member } = await (await as(USERS.member)).from("site_access").select("*");
    expect(member ?? []).toEqual([]);
  });

  it("the database refuses a hash in another format", async () => {
    const { error } = await admin.from("site_access").update({ password_hash: "plain text" }).eq("id", true);
    expect(error?.message).toMatch(/site_access_hash_format/);
  });

  it("backups leave it out", async () => {
    const { data } = await admin.rpc("backup_tables");
    const tables = (data ?? []) as unknown as string[];
    expect(tables.length).toBeGreaterThan(10);
    expect(tables).not.toContain("site_access");
  });

  it("the proxy's reader: the stored state, cached for a few seconds", async () => {
    await admin.from("site_access").update({ enabled: true }).eq("id", true);
    clearSiteAccessCache();
    const state = await siteAccessState();
    expect(state.enabled).toBe(true);
    expect(verifySitePassword("preview-password-1", state.passwordHash)).toBe(true);
    // Cached: a change shows after the TTL.
    await admin.from("site_access").update({ enabled: false }).eq("id", true);
    expect((await siteAccessState()).enabled).toBe(true);
    expect((await siteAccessState(Date.now() + 60_000)).enabled).toBe(false);
    await admin.from("site_access").update({ enabled: true }).eq("id", true);
  });
});
