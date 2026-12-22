// The client's address for rate limits (feedback, ESN token failures, the
// staging access code, the website password).
//
// The app runs behind a TLS reverse proxy (Caddy, nginx, Vercel) that
// appends the address it saw to X-Forwarded-For. Entries further left were
// sent by the client and can be anything – a limiter keyed on the first
// entry is bypassed by sending a new made-up address with every request.
// So the address is the entry TRUSTED_PROXY_HOPS (default 1: one proxy)
// from the right. Server only.

type Env = Record<string, string | undefined>;

/** How many proxies in front of the app append to X-Forwarded-For (TRUSTED_PROXY_HOPS, 1–5, default 1). */
export function trustedProxyHops(env: Env = process.env): number {
  const n = Number.parseInt(env.TRUSTED_PROXY_HOPS ?? "", 10);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : 1;
}

/** The client's address as the trusted proxy reports it, or "unknown". */
export function clientIp(headers: Headers, hops = trustedProxyHops()): string {
  const forwarded = (headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (forwarded.length) {
    // Fewer entries than proxies: the leftmost is the closest we know.
    return forwarded[Math.max(0, forwarded.length - hops)]!;
  }
  return headers.get("x-real-ip")?.trim() || "unknown";
}
