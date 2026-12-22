// Runs once when the server starts. A staging deployment with real
// credentials, a Google mode other than fake or the production database
// refuses to start (lib/staging.ts, docs/STAGING.md).
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") await import("./lib/staging/boot");
}

// A page, server action or route that throws: IT gets an alert (lib/alerts.ts).
// Redirects and notFound() are not errors and do not reach this hook.
export async function onRequestError(
  err: unknown,
  request: { path: string; method: string },
  context: { routePath: string; routeType: string }
) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { sendAlert } = await import("./lib/alerts");
  const e = err as { message?: string; digest?: string };
  const message = (e?.message ?? String(err)).split("\n")[0]!.slice(0, 500);
  await sendAlert(
    `request:${context.routePath}:${message}`,
    `${context.routeType} *${context.routePath}* failed (${request.method} ${request.path.split("?")[0]}): ${message}${e?.digest ? ` (digest ${e.digest})` : ""}`
  );
}
