// Asks the database one question; IT hears of it in Chat when it does not
// answer (app/api/awake/route.ts). The alert goes straight to the Chat webhook
// (lib/alerts.ts): the job queue is in the database that is down.

/** A short hiccup is no news: asked again after this. */
const AGAIN_MS = 5000;

export interface AwakeDeps {
  /** The error's message, or null when the database answered. */
  ask: () => Promise<string | null>;
  alert: (key: string, text: string) => Promise<unknown>;
  wait?: (ms: number) => Promise<unknown>;
}

export async function databaseAwake({ ask, alert, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }: AwakeDeps): Promise<boolean> {
  const tryOnce = () => ask().catch((err: unknown) => (err instanceof Error ? err.message : String(err)));
  if ((await tryOnce()) === null) return true;
  await wait(AGAIN_MS);
  const error = await tryOnce();
  if (error === null) return true;
  console.error("The database does not answer:", error);
  await alert("database", `the database does not answer (asked twice): ${error.split("\n")[0]!.slice(0, 300)}. Nobody can use the app. Look at the project in the Supabase dashboard: paused, restarting or out of space?`);
  return false;
}
