// The gate of every request (public.entry_check(), proxy.ts): the app checks
// the login token's signature itself, so the database has to say when a
// token's session was ended or its account blocked – the token alone stays
// valid for up to an hour.
import { describe, expect, it } from "vitest";
import { USERS, admin, anonClient, clientWithToken, passwordSession } from "../helpers/local";

const entry = async (token: string) => {
  const { data, error } = await (await clientWithToken(token)).rpc("entry_check");
  expect(error).toBeNull();
  return data;
};

describe("security: entry_check()", () => {
  it("lets a member in, and nobody whose session was ended – with the same, still valid token", async () => {
    const session = await passwordSession(USERS.signout);
    expect(await entry(session.access_token)).toBe("ok");
    const { error } = await admin.auth.admin.signOut(session.access_token, "local");
    expect(error).toBeNull();
    expect(await entry(session.access_token)).toBe("signed_out");
  });

  it("shuts a blocked account out at once", async () => {
    const session = await passwordSession(USERS.signout);
    expect(await entry(session.access_token)).toBe("ok");
    try {
      expect((await admin.auth.admin.updateUserById(USERS.signout.id, { ban_duration: "1h" })).error).toBeNull();
      expect(await entry(session.access_token)).toBe("signed_out");
    } finally {
      expect((await admin.auth.admin.updateUserById(USERS.signout.id, { ban_duration: "none" })).error).toBeNull();
    }
  });

  it("sends a member who has not accepted the rules to them", async () => {
    const session = await passwordSession(USERS.signout);
    const { data: before } = await admin.from("organiser_acknowledgements").select("*").eq("email", USERS.signout.email);
    try {
      await admin.from("organiser_acknowledgements").delete().eq("email", USERS.signout.email);
      expect(await entry(session.access_token)).toBe("rules");
    } finally {
      if (before?.length) await admin.from("organiser_acknowledgements").insert(before);
    }
  });

  it("is not for visitors", async () => {
    expect((await anonClient().rpc("entry_check")).error).not.toBeNull();
  });
});
