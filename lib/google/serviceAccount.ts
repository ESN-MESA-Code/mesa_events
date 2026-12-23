// Service-account access tokens for Google APIs (RFC 7523 JWT bearer), with
// an in-process cache. Used by the real Directory, Chat and Drive clients;
// never by the fakes. Server only.
//
// Two ways to sign the token request (a JWT, with `sub` for domain-wide
// delegation):
// * a JSON key (GOOGLE_SERVICE_ACCOUNT_KEY) – signed here; or
// * no key: workload identity federation (round 2026-12-23). On Vercel the
//   request's OIDC token is exchanged at Google's STS for a federated token,
//   and the IAM Credentials API signs the JWT (signJwt) – the Vercel project's
//   principal needs "Service Account Token Creator" on the service account.
//   (Vercel's own guide uses generateAccessToken, which cannot act as a user.)
import crypto from "node:crypto";
import { getVercelOidcTokenSync } from "@vercel/oidc";

export const TOKEN_URL = "https://oauth2.googleapis.com/token";
export const STS_URL = "https://sts.googleapis.com/v1/token";
const IAM_CREDENTIALS = "https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts";

export type Fetch = typeof fetch;

/** Signs the JWT claims as the service account, without a key (IAM Credentials signJwt). */
export type RemoteSigner = (claims: Record<string, unknown>, fetchFn: Fetch) => Promise<string>;

export interface ServiceAccount {
  email: string;
  /** PEM private key from the service account's JSON key – or, without one: */
  privateKey?: string;
  signJwt?: RemoteSigner;
}

/** Workload identity federation settings, the names of Vercel's GCP guide. */
export const FEDERATION_VARS = ["GCP_PROJECT_NUMBER", "GCP_WORKLOAD_IDENTITY_POOL_ID", "GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID"] as const;

/**
 * The service account from the environment, or null when not configured:
 * GOOGLE_SERVICE_ACCOUNT_EMAIL with GOOGLE_SERVICE_ACCOUNT_KEY, or with the
 * three GCP_* federation variables (no key).
 */
export function serviceAccountFromEnv(env: Record<string, string | undefined> = process.env): ServiceAccount | null {
  const email = env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  if (!email) return null;
  const key = env.GOOGLE_SERVICE_ACCOUNT_KEY;
  // Hosting dashboards often store the key's line breaks as "\n".
  if (key) return { email, privateKey: key.replace(/\\n/g, "\n") };
  if (FEDERATION_VARS.every((v) => env[v])) {
    const audience = `//iam.googleapis.com/projects/${env.GCP_PROJECT_NUMBER}/locations/global/workloadIdentityPools/${env.GCP_WORKLOAD_IDENTITY_POOL_ID}/providers/${env.GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID}`;
    return { email, signJwt: iamSigner(email, (fetchFn) => federatedToken(audience, getVercelOidcTokenSync(), fetchFn)) };
  }
  return null;
}

/** A Google access token for the workload's own identity, traded for its OIDC token at the STS. */
export async function federatedToken(audience: string, subjectToken: string, fetchFn: Fetch = fetch): Promise<string> {
  const res = await fetchFn(STS_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
      audience,
      scope: "https://www.googleapis.com/auth/cloud-platform",
      requested_token_type: "urn:ietf:params:oauth:token-type:access_token",
      subject_token: subjectToken,
      subject_token_type: "urn:ietf:params:oauth:token-type:jwt",
    }),
  });
  if (!res.ok) throw new Error(`Google STS token exchange failed (${res.status}): ${await res.text()}`);
  const { access_token } = (await res.json()) as { access_token?: string };
  if (!access_token) throw new Error("Google STS response without access_token");
  return access_token;
}

/**
 * Signs with IAM Credentials as `email`, the caller's token coming from
 * `callerToken` (the federated token on Vercel; `gcloud auth print-access-token`
 * in scripts/check-google.mjs).
 */
export function iamSigner(email: string, callerToken: (fetchFn: Fetch) => Promise<string>): RemoteSigner {
  return async (claims, fetchFn) => {
    const res = await fetchFn(`${IAM_CREDENTIALS}/${encodeURIComponent(email)}:signJwt`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await callerToken(fetchFn)}`, "Content-Type": "application/json" },
      body: JSON.stringify({ payload: JSON.stringify(claims) }),
    });
    if (!res.ok) throw new Error(`Signing as ${email} failed (${res.status}): ${await res.text()}`);
    const { signedJwt } = (await res.json()) as { signedJwt?: string };
    if (!signedJwt) throw new Error("IAM Credentials response without signedJwt");
    return signedJwt;
  };
}

const b64url = (data: string | Buffer) => Buffer.from(data).toString("base64url");

/** The claims of the JWT a service account trades for an access token. */
export function assertionClaims(sa: ServiceAccount, scopes: string[], subject?: string, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  return {
    iss: sa.email,
    scope: scopes.join(" "),
    aud: TOKEN_URL,
    iat,
    exp: iat + 3600,
    ...(subject && { sub: subject }),
  };
}

/** The JWT signed with the service account's key. */
export function signedAssertion(sa: ServiceAccount, scopes: string[], subject?: string, now = Date.now()): string {
  if (!sa.privateKey) throw new Error("signedAssertion needs a service account key");
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify(assertionClaims(sa, scopes, subject, now)));
  const signature = crypto.createSign("RSA-SHA256").update(`${header}.${claims}`).sign(sa.privateKey);
  return `${header}.${claims}.${b64url(signature)}`;
}

const cache = new Map<string, { token: string; expires: number }>();

export async function accessToken(
  sa: ServiceAccount,
  scopes: string[],
  subject?: string,
  fetchFn: Fetch = fetch
): Promise<string> {
  const key = `${sa.email}|${subject ?? ""}|${scopes.join(" ")}`;
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now() + 60_000) return hit.token;
  const res = await fetchFn(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: sa.privateKey
        ? signedAssertion(sa, scopes, subject)
        : sa.signJwt
          ? await sa.signJwt(assertionClaims(sa, scopes, subject), fetchFn)
          : (() => {
              throw new Error(`No way to sign as ${sa.email}: neither a key nor workload identity federation`);
            })(),
    }),
  });
  if (!res.ok) throw new Error(`Google token request failed (${res.status}): ${await res.text()}`);
  const { access_token, expires_in } = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!access_token) throw new Error("Google token response without access_token");
  cache.set(key, { token: access_token, expires: Date.now() + (expires_in ?? 3600) * 1000 });
  return access_token;
}

export function clearTokenCache() {
  cache.clear();
}
