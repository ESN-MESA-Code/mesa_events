// The real Google clients (Directory ported from MESAttendance, Chat, Drive)
// against a mocked fetch – no network – plus the client choice.
import { DriveAccessError, DriveBusyError, DriveRejectedError } from "@/lib/google/types";
import crypto from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GROUP_MEMBER_SCOPE, GoogleDirectoryClient, groupMemberEmails, isGroupMember } from "@/lib/google/directory";
import { GoogleChatClient, chatMessageId } from "@/lib/google/chat";
import { GoogleDriveClient } from "@/lib/google/drive";
import { accessToken, clearTokenCache, serviceAccountFromEnv, signedAssertion } from "@/lib/google/serviceAccount";
import { googleClients, googleMode } from "@/lib/google";
import { wider } from "@/lib/jobs/driveFolders";
import { CalendarGoneError, GoogleCalendarClient, NoCalendarAccountError } from "@/lib/google/calendar";
import { MemoryChatClient, MemoryDriveClient } from "@/lib/google/fakes";

const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const sa = { email: "sync@project.iam.gserviceaccount.com", privateKey: pem };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** A fetch mock answering with `responses` in turn (the token request first, if any). */
function fetchReturning(...responses: Response[]) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- typed so the calls can be inspected
  const fn = vi.fn(async (..._args: unknown[]) => responses.shift()!);
  return { fn, fetch: fn as unknown as typeof fetch };
}

const calls = (fn: ReturnType<typeof vi.fn>) =>
  fn.mock.calls.map((c) => ({ url: String(c[0]), init: (c[1] ?? {}) as RequestInit }));

beforeEach(() => clearTokenCache());

describe("service account", () => {
  it("is null without email and key", () => {
    expect(serviceAccountFromEnv({})).toBeNull();
    expect(serviceAccountFromEnv({ GOOGLE_SERVICE_ACCOUNT_EMAIL: "x" })).toBeNull();
  });

  it("restores line breaks stored as \\n", () => {
    expect(serviceAccountFromEnv({ GOOGLE_SERVICE_ACCOUNT_EMAIL: sa.email, GOOGLE_SERVICE_ACCOUNT_KEY: pem.replace(/\n/g, "\\n") })).toEqual(sa);
  });

  it("signs an RS256 JWT for the scopes, verifiable with the public key", () => {
    const now = Date.UTC(2026, 9, 28);
    const jwt = signedAssertion(sa, [GROUP_MEMBER_SCOPE], "admin@esnmesa.org", now);
    const [header, claims, signature] = jwt.split(".");
    expect(JSON.parse(Buffer.from(header, "base64url").toString())).toEqual({ alg: "RS256", typ: "JWT" });
    expect(JSON.parse(Buffer.from(claims, "base64url").toString())).toEqual({
      iss: sa.email,
      sub: "admin@esnmesa.org",
      scope: GROUP_MEMBER_SCOPE,
      aud: "https://oauth2.googleapis.com/token",
      iat: now / 1000,
      exp: now / 1000 + 3600,
    });
    expect(crypto.createVerify("RSA-SHA256").update(`${header}.${claims}`).verify(publicKey, Buffer.from(signature, "base64url"))).toBe(true);
    expect(JSON.parse(Buffer.from(signedAssertion(sa, ["s"]).split(".")[1], "base64url").toString())).not.toHaveProperty("sub");
  });

  it("trades the assertion for a token and caches it", async () => {
    const { fn, fetch } = fetchReturning(json({ access_token: "ya29.token", expires_in: 3600 }));
    expect(await accessToken(sa, ["s"], undefined, fetch)).toBe("ya29.token");
    expect(await accessToken(sa, ["s"], undefined, fetch)).toBe("ya29.token");
    expect(fn).toHaveBeenCalledTimes(1);
    const body = new URLSearchParams(String(calls(fn)[0].init.body));
    expect(body.get("grant_type")).toBe("urn:ietf:params:oauth:grant-type:jwt-bearer");
  });

  it("fails loudly when Google refuses", async () => {
    await expect(accessToken(sa, ["s"], undefined, fetchReturning(json({ error: "unauthorized_client" }, 401)).fetch)).rejects.toThrow("401");
  });
});

describe("service account without a key (workload identity federation)", () => {
  const FED = {
    GOOGLE_SERVICE_ACCOUNT_EMAIL: "app@mesa-events.iam.gserviceaccount.com",
    GCP_PROJECT_NUMBER: "123456789012",
    GCP_WORKLOAD_IDENTITY_POOL_ID: "vercel",
    GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID: "vercel",
  };

  it("needs all three GCP_* variables; a key wins over them", () => {
    expect(serviceAccountFromEnv({ ...FED, GCP_WORKLOAD_IDENTITY_POOL_ID: "" })).toBeNull();
    const fed = serviceAccountFromEnv(FED)!;
    expect(fed.email).toBe(FED.GOOGLE_SERVICE_ACCOUNT_EMAIL);
    expect(fed.privateKey).toBeUndefined();
    expect(fed.signJwt).toBeTypeOf("function");
    expect(serviceAccountFromEnv({ ...FED, GOOGLE_SERVICE_ACCOUNT_KEY: pem })!.privateKey).toBe(pem);
    expect(googleMode(FED)).toBe("real");
    expect(googleMode({ ...FED, APP_ENV: "staging" })).toBe("fake");
  });

  it("trades Vercel's OIDC token at the STS, has IAM sign the JWT with sub, then gets the token", async () => {
    vi.stubEnv("VERCEL_OIDC_TOKEN", "vercel.oidc.jwt");
    try {
      const { fn, fetch } = fetchReturning(
        json({ access_token: "federated", expires_in: 3600 }),
        json({ keyId: "k", signedJwt: "signed.jwt.value" }),
        json({ access_token: "ya29.delegated", expires_in: 3600 })
      );
      const fed = serviceAccountFromEnv(FED)!;
      expect(await accessToken(fed, [GROUP_MEMBER_SCOPE], "events-bot@esnmesa.org", fetch)).toBe("ya29.delegated");
      const [sts, sign, token] = calls(fn);
      expect(sts.url).toBe("https://sts.googleapis.com/v1/token");
      expect(JSON.parse(String(sts.init.body))).toMatchObject({
        audience: "//iam.googleapis.com/projects/123456789012/locations/global/workloadIdentityPools/vercel/providers/vercel",
        subject_token: "vercel.oidc.jwt",
        subject_token_type: "urn:ietf:params:oauth:token-type:jwt",
      });
      expect(sign.url).toBe(
        "https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/app%40mesa-events.iam.gserviceaccount.com:signJwt"
      );
      expect((sign.init.headers as Record<string, string>).Authorization).toBe("Bearer federated");
      const claims = JSON.parse(JSON.parse(String(sign.init.body)).payload);
      expect(claims).toMatchObject({
        iss: FED.GOOGLE_SERVICE_ACCOUNT_EMAIL,
        sub: "events-bot@esnmesa.org",
        scope: GROUP_MEMBER_SCOPE,
        aud: "https://oauth2.googleapis.com/token",
      });
      expect(claims.exp - claims.iat).toBe(3600);
      expect(new URLSearchParams(String(token.init.body)).get("assertion")).toBe("signed.jwt.value");
      // Cached like a key's token: no second round.
      await accessToken(fed, [GROUP_MEMBER_SCOPE], "events-bot@esnmesa.org", fetch);
      expect(fn).toHaveBeenCalledTimes(3);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("says what failed when the STS or the signing refuses", async () => {
    vi.stubEnv("VERCEL_OIDC_TOKEN", "t");
    try {
      const fed = serviceAccountFromEnv(FED)!;
      await expect(accessToken(fed, ["s"], undefined, fetchReturning(json({ error: "invalid_target" }, 400)).fetch)).rejects.toThrow(
        "STS token exchange failed (400)"
      );
      await expect(
        accessToken(fed, ["s"], undefined, fetchReturning(json({ access_token: "f" }), json({ error: { code: 403 } }, 403)).fetch)
      ).rejects.toThrow("Signing as app@mesa-events.iam.gserviceaccount.com failed (403)");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("refuses without the request's OIDC token", async () => {
    vi.stubEnv("VERCEL_OIDC_TOKEN", "");
    try {
      await expect(accessToken(serviceAccountFromEnv(FED)!, ["s"], undefined, fetchReturning().fetch)).rejects.toThrow("x-vercel-oidc-token");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("Directory API", () => {
  it("follows the pages and keeps active users, lower-cased", async () => {
    const { fn, fetch } = fetchReturning(
      json({
        members: [
          { email: "Chair@esnmesa.org", type: "USER", status: "ACTIVE" },
          { email: "sub-group@esnmesa.org", type: "GROUP", status: "ACTIVE" },
          { email: "gone@esnmesa.org", type: "USER", status: "SUSPENDED" },
        ],
        nextPageToken: "p2",
      }),
      json({ members: [{ email: "treasurer@esnmesa.org", type: "USER", status: "ACTIVE" }] })
    );
    expect(await groupMemberEmails("board@esnmesa.org", "token", fetch)).toEqual(["chair@esnmesa.org", "treasurer@esnmesa.org"]);
    const urls = fn.mock.calls.map((c) => new URL(String(c[0])));
    expect(urls[0].pathname).toBe("/admin/directory/v1/groups/board%40esnmesa.org/members");
    expect(urls[0].searchParams.get("includeDerivedMembership")).toBe("true");
    expect(urls[1].searchParams.get("pageToken")).toBe("p2");
  });

  it("fails on an error instead of returning an empty group", async () => {
    await expect(groupMemberEmails("board@esnmesa.org", "token", fetchReturning(json({}, 403)).fetch)).rejects.toThrow("403");
  });

  it("asks hasMember", async () => {
    const { fn, fetch } = fetchReturning(json({ isMember: true }));
    expect(await isGroupMember("board@esnmesa.org", "chair@esnmesa.org", "t", fetch)).toBe(true);
    expect(String(fn.mock.calls[0][0])).toBe(
      "https://admin.googleapis.com/admin/directory/v1/groups/board%40esnmesa.org/hasMember/chair%40esnmesa.org"
    );
  });

  it("the client gets a token for the read-only scope first", async () => {
    const { fn, fetch } = fetchReturning(json({ access_token: "t" }), json({ isMember: false }));
    expect(await new GoogleDirectoryClient(sa, "admin@esnmesa.org", fetch).isGroupMember("g@esnmesa.org", "x@esnmesa.org")).toBe(false);
    expect(calls(fn)[1].init.headers).toEqual({ Authorization: "Bearer t" });
  });
});

describe("Chat API", () => {
  it("builds valid client message ids", () => {
    expect(chatMessageId("description:3F2A-Event_ID")).toBe("client-description-3f2a-event-id");
    expect(chatMessageId("x".repeat(100))).toHaveLength(63);
    expect(chatMessageId("x".repeat(100))).toMatch(/^client-[a-z0-9-]+$/);
  });

  it("creates a space with a request id (idempotent retries)", async () => {
    const { fn, fetch } = fetchReturning(json({ access_token: "t" }), json({ name: "spaces/AAA", spaceUri: "https://chat.google.com/room/AAA" }));
    const chat = new GoogleChatClient(sa, "bot@esnmesa.org", fetch);
    expect(await chat.createSpace({ displayName: "Pub Quiz – 5 Nov", requestId: "space-1" })).toEqual({
      name: "spaces/AAA",
      url: "https://chat.google.com/room/AAA",
    });
    const call = calls(fn)[1];
    expect(call.url).toBe("https://chat.googleapis.com/v1/spaces?requestId=space-1");
    expect(JSON.parse(String(call.init.body))).toEqual({ spaceType: "SPACE", displayName: "Pub Quiz – 5 Nov" });
  });

  it("treats an existing member / message as success", async () => {
    const { fn, fetch } = fetchReturning(json({ access_token: "t" }), json({}, 409), json({}, 409), json({}, 404));
    const chat = new GoogleChatClient(sa, "bot@esnmesa.org", fetch);
    await chat.addMember("spaces/AAA", "x@esnmesa.org");
    expect(await chat.postMessage("spaces/AAA", "Hi", "welcome:1")).toEqual({ name: "spaces/AAA/messages/client-welcome-1" });
    await chat.removeMember("spaces/AAA", "gone@esnmesa.org");
    expect(calls(fn).slice(1).map((c) => c.init.method)).toEqual(["POST", "POST", "DELETE"]);
    // spaces/{space}/members/{email}: "users/…" in there is an unknown member, and the 404 hid it (2026-12-26).
    expect(calls(fn)[3].url).toBe("https://chat.googleapis.com/v1/spaces/AAA/members/gone%40esnmesa.org");
  });

  it("a space whose name is taken gets one of its own; a rename that is taken is not an error (2026-12-26)", async () => {
    const { fn, fetch } = fetchReturning(json({ access_token: "t" }), json({}, 409), json({ name: "spaces/BBB", spaceUri: "https://chat.google.com/room/BBB" }), json({}, 409));
    const chat = new GoogleChatClient(sa, "bot@esnmesa.org", fetch);
    expect((await chat.createSpace({ displayName: "Pub Quiz", requestId: "mesa-event-12ab" })).name).toBe("spaces/BBB");
    expect(JSON.parse(String(calls(fn)[2].init.body)).displayName).toBe("Pub Quiz (12ab)");
    await chat.renameSpace("spaces/BBB", "Pub Quiz · Fri");
    expect(calls(fn)[3].url).toBe("https://chat.googleapis.com/v1/spaces/BBB?updateMask=displayName");
  });

  it("an edit says when the message was deleted in Chat", async () => {
    const { fetch } = fetchReturning(json({ access_token: "t" }), json({}), json({}, 404));
    const chat = new GoogleChatClient(sa, "bot@esnmesa.org", fetch);
    expect(await chat.updateMessage("spaces/A/messages/1", "x")).toBe(true);
    expect(await chat.updateMessage("spaces/A/messages/1", "x")).toBe(false);
  });

  it("truncates the space description to Chat's 4,096 characters", async () => {
    const { fn, fetch } = fetchReturning(json({ access_token: "t" }), json({}));
    await new GoogleChatClient(sa, "bot@esnmesa.org", fetch).updateSpaceDetails("spaces/AAA", { description: "d".repeat(5000), guidelines: "g" });
    const body = JSON.parse(String(calls(fn)[1].init.body));
    expect(body.spaceDetails.description).toHaveLength(4096);
    expect(calls(fn)[1].url).toBe("https://chat.googleapis.com/v1/spaces/AAA?updateMask=spaceDetails");
  });

  it("sends every text as Chat's own markup, so single line breaks and *bold* stay (2026-12-24)", async () => {
    const { fn, fetch } = fetchReturning(json({ access_token: "t" }), json({ name: "spaces/A/messages/1" }), json({}));
    const chat = new GoogleChatClient(sa, "bot@esnmesa.org", fetch);
    await chat.postMessage("spaces/A", "*Plan*\n→ one\n→ two", "p");
    await chat.updateMessage("spaces/A/messages/1", "*Plan*\n→ three");
    const [, post, patch] = calls(fn);
    expect(JSON.parse(String(post.init.body))).toEqual({ text: "*Plan*\n→ one\n→ two", markupSyntax: "MARKUP_SYNTAX_CHAT" });
    expect(patch.url).toBe("https://chat.googleapis.com/v1/spaces/A/messages/1?updateMask=text");
    expect(JSON.parse(String(patch.init.body))).toEqual({ text: "*Plan*\n→ three", markupSyntax: "MARKUP_SYNTAX_CHAT" });
  });

  it("posts the status as text from the bot user, pins it, and says when it was deleted", async () => {
    const { fn, fetch } = fetchReturning(json({ access_token: "t" }), json({ name: "spaces/A/messages/client-status-1" }), json({}, 409), json({}, 404));
    const chat = new GoogleChatClient(sa, "bot@esnmesa.org", fetch);
    const content = { text: "📌 *Quiz*", card: { header: { title: "Quiz" } }, fallback: "📌 Quiz" };
    expect(await chat.postStatus("spaces/A", content, "status-1")).toEqual({ name: "spaces/A/messages/client-status-1", postedAs: "user" });
    await chat.pinMessage("spaces/A/messages/client-status-1"); // pinned already: fine
    expect(await chat.updateStatus("spaces/A/messages/client-status-1", "user", content)).toBe(false);
    const pin = calls(fn)[2];
    expect(pin.url).toBe("https://chat.googleapis.com/v1/spaces/A/messagePins");
    expect(JSON.parse(String(pin.init.body))).toEqual({ message: "spaces/A/messages/client-status-1" });
  });

  it("with cards on, the Chat app joins the space and posts and edits the card itself", async () => {
    const { fn, fetch } = fetchReturning(json({ access_token: "member" }), json({}, 409), json({ access_token: "app" }), json({ name: "spaces/A/messages/client-status-1" }), json({}));
    const chat = new GoogleChatClient(sa, "bot@esnmesa.org", fetch, { cards: true });
    const content = { text: "📌 *Quiz*", card: { header: { title: "Quiz" } }, fallback: "📌 Quiz" };
    expect(await chat.postStatus("spaces/A", content, "status-1")).toEqual({ name: "spaces/A/messages/client-status-1", postedAs: "app" });
    expect(await chat.updateStatus("spaces/A/messages/client-status-1", "app", content)).toBe(true);
    const [, join, appToken, post, patch] = calls(fn);
    expect(JSON.parse(String(join.init.body))).toEqual({ member: { name: "users/app", type: "BOT" } });
    // The app's own token: nobody is impersonated.
    const claims = JSON.parse(Buffer.from(new URLSearchParams(String(appToken.init.body)).get("assertion")!.split(".")[1], "base64url").toString());
    expect(claims).toMatchObject({ scope: "https://www.googleapis.com/auth/chat.bot" });
    expect(claims.sub).toBeUndefined();
    expect((post.init.headers as Record<string, string>).Authorization).toBe("Bearer app");
    expect(JSON.parse(String(post.init.body))).toEqual({ fallbackText: "📌 Quiz", cardsV2: [{ cardId: "event-status", card: content.card }] });
    expect(patch.url).toBe("https://chat.googleapis.com/v1/spaces/A/messages/client-status-1?updateMask=cardsV2");
  });

  it("the Chat app may not join: the status and buttons go out as text (2026-12-28)", async () => {
    const { fn, fetch } = fetchReturning(json({ error: "unauthorized_client" }, 401), json({ access_token: "t" }), json({ name: "spaces/A/messages/s" }), json({ name: "spaces/A/messages/m" }));
    const chat = new GoogleChatClient(sa, "bot@esnmesa.org", fetch, { cards: true });
    expect(await chat.postStatus("spaces/A", { text: "📌 *Quiz*", card: {}, fallback: "Quiz" }, "s")).toEqual({ name: "spaces/A/messages/s", postedAs: "user" });
    // Asked once: the second message goes straight to text.
    await chat.postMessage("spaces/A", { text: "Hi <users/oc@esnmesa.org>", buttons: [{ label: "Open", url: "https://e/1" }] }, "m");
    expect(calls(fn)).toHaveLength(4);
    expect(JSON.parse(String(calls(fn)[3]!.init.body))).toEqual({ text: "Hi <users/oc@esnmesa.org>\n<https://e/1|Open>", markupSyntax: "MARKUP_SYNTAX_CHAT" });
  });

  it("an outage while joining is retried, not turned into text", async () => {
    const { fetch } = fetchReturning(json({ access_token: "m" }), json({ error: "down" }, 503));
    await expect(new GoogleChatClient(sa, "bot@esnmesa.org", fetch, { cards: true }).postStatus("spaces/A", { text: "x", card: {}, fallback: "x" }, "s")).rejects.toThrow("503");
  });

  it("a message with a button: in the status's thread, by the app, people mentioned by id", async () => {
    const { fn, fetch } = fetchReturning(
      json({ access_token: "user" }), json({ thread: { name: "spaces/A/threads/T" } }),
      json({ access_token: "member" }), json({}),
      json({ member: { name: "users/123" } }),
      json({ access_token: "app" }), json({ name: "spaces/A/messages/m" })
    );
    const chat = new GoogleChatClient(sa, "bot@esnmesa.org", fetch, { cards: true });
    await chat.postMessage("spaces/A", { text: "✍️ <users/oc@esnmesa.org> write", buttons: [{ label: "Write", url: "https://e/1" }] }, "m", { replyTo: "spaces/A/messages/status" });
    const all = calls(fn);
    expect(all[4]!.url).toBe("https://chat.googleapis.com/v1/spaces/A/members/oc%40esnmesa.org");
    expect(all[6]!.url).toBe("https://chat.googleapis.com/v1/spaces/A/messages?messageId=client-m&messageReplyOption=REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD");
    expect((all[6]!.init.headers as Record<string, string>).Authorization).toBe("Bearer app");
    expect(JSON.parse(String(all[6]!.init.body))).toEqual({
      text: "✍️ <users/123> write", markupSyntax: "MARKUP_SYNTAX_CHAT", thread: { name: "spaces/A/threads/T" },
      accessoryWidgets: [{ buttonList: { buttons: [{ text: "Write", type: "FILLED", onClick: { openLink: { url: "https://e/1" } } }] } }],
    });
  });

  it("fails on other errors (the job is retried)", async () => {
    const { fetch } = fetchReturning(json({ access_token: "t" }), json({ error: "boom" }, 500));
    await expect(new GoogleChatClient(sa, "bot@esnmesa.org", fetch).updateMessage("spaces/A/messages/1", "x")).rejects.toThrow("500");
  });
});

describe("Drive API", () => {
  it("finds or creates each folder of the path below the root", async () => {
    const { fn, fetch } = fetchReturning(
      json({ access_token: "t" }),
      json({ files: [{ id: "sem1", mimeType: "application/vnd.google-apps.folder" }] }), // WiSe_26-27 exists
      json({ files: [] }), // event folder missing
      json({ id: "folder1" }) // created
    );
    const drive = new GoogleDriveClient(sa, "root", undefined, fetch);
    expect(await drive.ensureFolder(["WiSe_26-27", "2026-11-02 Pub's quiz"])).toEqual({ id: "folder1", url: "https://drive.google.com/drive/folders/folder1" });
    const [, first, second, create] = calls(fn);
    expect(decodeURIComponent(first.url)).toContain("name = 'WiSe_26-27' and 'root' in parents");
    expect(decodeURIComponent(second.url)).toContain("name = '2026-11-02 Pub\\'s quiz' and 'sem1' in parents");
    expect(first.url).toContain("supportsAllDrives=true");
    expect(JSON.parse(String(create.init.body))).toEqual({ name: "2026-11-02 Pub's quiz", mimeType: "application/vnd.google-apps.folder", parents: ["sem1"] });
  });

  it("makes an event folder with its reserved id and stamp; a repeat finds the first one", async () => {
    const node = { id: "r1", name: "2026-11-02 Quiz", mimeType: "application/vnd.google-apps.folder", parents: ["sem1"], appProperties: { mesaKind: "workspace", mesaEventId: "e1" } };
    const { fn, fetch } = fetchReturning(json({ access_token: "t" }), json({ ids: ["r1"] }), json({ error: { errors: [{ reason: "fileIdInUse" }] } }, 409), json(node));
    const drive = new GoogleDriveClient(sa, "root", undefined, fetch);
    const id = await drive.newFolderId();
    const stamp = { eventId: "e1", kind: "workspace" } as const;
    expect(await drive.createFolder({ id, name: node.name, parentId: "sem1", stamp })).toEqual({ id: "r1", name: node.name, mimeType: node.mimeType, parentId: "sem1", trashed: false, stamp, targetId: null });
    const create = calls(fn)[2];
    expect(JSON.parse(String(create.init.body))).toEqual({ id: "r1", name: node.name, mimeType: node.mimeType, parents: ["sem1"], appProperties: node.appProperties });
  });

  it("locks a Doc again when the update fails, and says so when that fails too", async () => {
    const stamp = { eventId: "e1", kind: "info" } as const;
    const { fn, fetch } = fetchReturning(json({ access_token: "t" }), json({ id: "d" }), json({ error: "write" }, 500), json({ id: "d" }));
    await expect(new GoogleDriveClient(sa, "root", undefined, fetch).replaceDoc("d", "<p>x</p>", stamp)).rejects.toThrow(/Writing a Doc failed \(500\)/);
    const restrictions = calls(fn).filter((c) => String(c.init.body).includes("contentRestrictions")).map((c) => JSON.parse(String(c.init.body)).contentRestrictions[0].readOnly);
    expect(restrictions).toEqual([false, true]);
    clearTokenCache();
    const both = fetchReturning(json({ access_token: "t" }), json({ id: "d" }), json({ error: "write" }, 500), json({ error: "lock" }, 500));
    await expect(new GoogleDriveClient(sa, "root", undefined, both.fetch).replaceDoc("d", "<p>x</p>", stamp)).rejects.toThrow(/Writing a Doc failed.*not read-only again/);
    clearTokenCache();
    // Making one leaves the lock to the job, which stores the id first.
    const made = fetchReturning(json({ access_token: "t" }), json({ id: "n" }));
    expect((await new GoogleDriveClient(sa, "root", undefined, made.fetch).createDoc("f", "Event info", "<p>x</p>", stamp)).id).toBe("n");
    expect(calls(made.fn)).toHaveLength(2);
  });

  it("reads a used-up quota as \"wait\", a refusal as a refusal, and leaves a server error open", async () => {
    const quota = "Quota exceeded for quota metric 'Queries' and limit 'Queries per minute per user'";
    const say = async (status: number, text: string) => {
      clearTokenCache();
      const { fetch } = fetchReturning(json({ access_token: "t" }), json({ error: { message: text } }, status));
      return new GoogleDriveClient(sa, "root", undefined, fetch).getNode("x").catch((e: unknown) => e);
    };
    for (const [status, text] of [[403, quota], [403, "userRateLimitExceeded"], [403, "rateLimitExceeded"], [403, "User Rate Limit Exceeded"], [429, "slow down"]] as const) {
      const e = await say(status, text);
      expect(e).toBeInstanceOf(DriveBusyError);
      expect(e).not.toBeInstanceOf(DriveAccessError);
    }
    expect(await say(403, "insufficientFilePermissions")).toBeInstanceOf(DriveAccessError);
    const full = await say(403, "storageQuotaExceeded");
    expect(full).toBeInstanceOf(DriveRejectedError);
    expect(full).not.toBeInstanceOf(DriveBusyError);
    expect(full).not.toBeInstanceOf(DriveAccessError);
    expect(await say(400, "bad")).toBeInstanceOf(DriveRejectedError);
    for (const status of [500, 503, 408]) expect(await say(status, "?")).not.toBeInstanceOf(DriveRejectedError);
    // No token: Drive was never asked.
    clearTokenCache();
    await expect(new GoogleDriveClient(sa, "root", undefined, fetchReturning(json({ error: "invalid_grant" }, 400)).fetch).createDoc("f", "x", "", { eventId: "e", kind: "info" })).rejects.toBeInstanceOf(DriveRejectedError);
  });

  it("stamps a copy with its original and marks access that ends or covers a part", async () => {
    const { fn, fetch } = fetchReturning(
      json({ access_token: "t" }),
      json({ id: "c" }),
      json({ permissions: [{ id: "a", role: "reader" }, { id: "b", role: "reader", expirationTime: "2027-01-01T00:00:00Z" }, { id: "c", role: "reader", view: "published" }, { id: "d", role: "reader", view: "metadata" }] })
    );
    const drive = new GoogleDriveClient(sa, "root", undefined, fetch);
    await drive.copyFile("orig", "to", { eventId: "e1", kind: "copy", source: "orig" });
    expect(JSON.parse(String(calls(fn)[1].init.body))).toEqual({ parents: ["to"], appProperties: { mesaKind: "copy", mesaEventId: "e1", mesaSource: "orig" } });
    expect(await drive.readers("x")).toEqual(["a:reader", "b:reader~until 2027-01-01T00:00:00Z", "c:reader~published"]);
  });

  it("compares access by who, and takes an empty list for an unknown one", () => {
    expect(wider(["members:reader"], ["members:writer"])).toBe(false);
    expect(wider(["members:reader", "guest:reader"], ["members:reader"])).toBe(true);
    expect(wider(["oc:reader"], ["members:reader", "oc:reader"])).toBe(false);
    expect(wider([], ["members:reader"])).toBe(true);
    // For a while is not for good; but whoever has it for a while has it now.
    expect(wider(["members:reader"], ["members:reader~until 2027-01-01T00:00:00Z"])).toBe(true);
    expect(wider(["guest:reader~until 2027-01-01T00:00:00Z"], ["members:reader"])).toBe(true);
  });

  it("searches stamps in the shared drive, renames and moves in one call, compares access without name-only readers", async () => {
    const { fn, fetch } = fetchReturning(
      json({ access_token: "t" }),
      json({ driveId: "D" }),
      json({ files: [] }),
      json({ id: "f" }),
      json({ permissions: [{ id: "b", role: "reader" }, { id: "x", role: "reader", view: "metadata" }, { id: "a", role: "fileOrganizer" }] })
    );
    const drive = new GoogleDriveClient(sa, "root", undefined, fetch);
    await drive.findStamped({ eventId: "e1", kind: "photos" });
    await drive.patchNode("f", { name: "New", move: { from: "p1", to: "p2" } });
    expect(await drive.readers("f")).toEqual(["a:fileOrganizer", "b:reader"]);
    const [, , search, patch] = calls(fn);
    expect(decodeURIComponent(search.url)).toContain("appProperties has { key='mesaKind' and value='photos' } and appProperties has { key='mesaEventId' and value='e1' }");
    expect(search.url).toContain("corpora=drive&driveId=D");
    expect(patch.url).toContain("addParents=p2&removeParents=p1");
    expect(JSON.parse(String(patch.init.body))).toEqual({ name: "New" });
  });

  it("tells not there, refused and too fast apart", async () => {
    const drive = (...r: Response[]) => (clearTokenCache(), new GoogleDriveClient(sa, "root", undefined, fetchReturning(json({ access_token: "t" }), ...r).fetch));
    expect(await drive(json({}, 404)).getNode("x")).toBeNull();
    await expect(drive(json({ error: { errors: [{ reason: "insufficientFilePermissions" }] } }, 403)).getNode("x")).rejects.toBeInstanceOf(DriveAccessError);
    await expect(drive(json({ error: { errors: [{ reason: "userRateLimitExceeded" }] } }, 403)).getNode("x")).rejects.not.toBeInstanceOf(DriveAccessError);
  });

  it("counts files through pages and subfolders, not the folders", async () => {
    const F = "application/vnd.google-apps.folder";
    const { fetch } = fetchReturning(
      json({ access_token: "t" }),
      json({ files: [{ id: "a", mimeType: "image/jpeg" }, { id: "videos", mimeType: F }], nextPageToken: "p2" }),
      json({ files: [{ id: "c", mimeType: "video/mp4" }] }), // subfolder "videos"
      json({ files: [{ id: "b", mimeType: "image/heic" }] }) // page 2
    );
    expect(await new GoogleDriveClient(sa, "root", undefined, fetch).countFiles("folder1")).toBe(3);
  });

  it("reports Drive errors", async () => {
    const { fetch } = fetchReturning(json({ access_token: "t" }), json({ error: "denied" }, 403));
    await expect(new GoogleDriveClient(sa, "root", undefined, fetch).countFiles("folder1")).rejects.toThrow(/Drive search failed \(403\)/);
  });
});

describe("Calendar API", () => {
  const body = { summary: "Quiz" } as never;

  it("creates the member's calendar with its labels, as the member, with the narrow scope", async () => {
    const { fn, fetch } = fetchReturning(json({ access_token: "t" }), json({ id: "cal1" }));
    const id = await new GoogleCalendarClient(sa, fetch).createCalendar("mia@esnmesa.org", { summary: "MESA Events", description: "d", labels: [{ id: "l1", name: "ESN event", color: "#039be5" }] });
    expect(id).toBe("cal1");
    const [token, create] = calls(fn);
    const claims = JSON.parse(Buffer.from(new URLSearchParams(String(token.init.body)).get("assertion")!.split(".")[1], "base64url").toString());
    expect(claims).toMatchObject({ sub: "mia@esnmesa.org", scope: "https://www.googleapis.com/auth/calendar.app.created" });
    expect(JSON.parse(String(create.init.body))).toMatchObject({ summary: "MESA Events", labelProperties: { eventLabels: [{ id: "l1", name: "ESN event", backgroundColor: "#039be5" }] } });
  });

  it("replaces an entry, or creates it with our id", async () => {
    const { fn, fetch } = fetchReturning(json({ access_token: "t" }), json({}, 404), json({ id: "ev1" }));
    await new GoogleCalendarClient(sa, fetch).putEntry("mia@esnmesa.org", "c@group", "ev1", body);
    const [, put, post] = calls(fn);
    expect([put.init.method, put.url]).toEqual(["PUT", "https://www.googleapis.com/calendar/v3/calendars/c%40group/events/ev1?eventLabelVersion=1"]);
    expect(post.init.method).toBe("POST");
    expect(JSON.parse(String(post.init.body))).toEqual({ id: "ev1", summary: "Quiz" });
  });

  it("tells a deleted calendar and a missing account from other errors", async () => {
    const gone = fetchReturning(json({ access_token: "t" }), json({}, 404), json({}, 404));
    await expect(new GoogleCalendarClient(sa, gone.fetch).putEntry("mia@esnmesa.org", "c", "ev1", body)).rejects.toBeInstanceOf(CalendarGoneError);
    const suspended = fetchReturning(json({ error: "invalid_grant" }, 400));
    await expect(new GoogleCalendarClient(sa, suspended.fetch).deleteEntry("left@esnmesa.org", "c", "ev1")).rejects.toBeInstanceOf(NoCalendarAccountError);
    const setup = fetchReturning(json({ error: "unauthorized_client" }, 401));
    await expect(new GoogleCalendarClient(sa, setup.fetch).deleteEntry("new@esnmesa.org", "c", "ev1")).rejects.not.toBeInstanceOf(NoCalendarAccountError);
    const already = fetchReturning(json({ access_token: "t" }), json({}, 410));
    await new GoogleCalendarClient(sa, already.fetch).deleteEntry("mia@esnmesa.org", "c", "ev1");
  });
});

describe("memory Drive fake", () => {
  it("reuses folders by name and counts what members added", async () => {
    const drive = new MemoryDriveClient();
    const a = await drive.ensureFolder(["SoSe_26", "2026-05-01 Hike"]);
    expect(await drive.ensureFolder(["SoSe_26", "2026-05-01 Hike"])).toEqual(a);
    expect(await drive.countFiles(a.id)).toBe(0);
    drive.addFile(a.id, "1.jpg");
    const sub = await drive.ensureFolder(["SoSe_26", "2026-05-01 Hike", "Videos"]);
    drive.addFile(sub.id, "1.mp4");
    expect(await drive.countFiles(a.id)).toBe(2);
  });
});

describe("client choice", () => {
  it("uses fakes without a service account and real clients with one", () => {
    expect(googleMode({})).toBe("fake");
    expect(googleMode({ GOOGLE_SERVICE_ACCOUNT_EMAIL: "a", GOOGLE_SERVICE_ACCOUNT_KEY: "k" })).toBe("real");
    expect(googleMode({ GOOGLE_MODE: "fake", GOOGLE_SERVICE_ACCOUNT_EMAIL: "a", GOOGLE_SERVICE_ACCOUNT_KEY: "k" })).toBe("fake");
  });

  it("refuses real mode without credentials", () => {
    expect(() => googleClients({} as never, { GOOGLE_MODE: "real" })).toThrow(/GOOGLE_SERVICE_ACCOUNT/);
  });

  it("real mode without a Chat subject fails the Chat calls, not the app", async () => {
    const clients = googleClients({} as never, { GOOGLE_SERVICE_ACCOUNT_EMAIL: sa.email, GOOGLE_SERVICE_ACCOUNT_KEY: pem });
    expect(clients.mode).toBe("real");
    await expect(clients.chat.addMember("s", "e")).rejects.toThrow(/GOOGLE_CHAT_SUBJECT/);
  });
});

describe("memory fake", () => {
  it("is idempotent like the real API", async () => {
    const chat = new MemoryChatClient();
    const a = await chat.createSpace({ displayName: "A", requestId: "r1" });
    expect(await chat.createSpace({ displayName: "A", requestId: "r1" })).toEqual(a);
    await chat.postMessage(a.name, "one", "m1");
    await chat.postMessage(a.name, "two", "m1");
    expect([...chat.messages.values()].map((m) => m.text)).toEqual(["one"]);
  });
});
