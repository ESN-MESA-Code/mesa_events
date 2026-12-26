// Calling a server action from the browser (2026-12-26). run() on the server
// answers every refusal as { ok: false }; a promise that rejects means the
// call never got there or back: no connection, or a page left open across a
// release. Uncaught inside a transition, that replaced the whole page with an
// error – and what was typed with it.
import type { ActionResult } from "@/lib/actions/core";

export const NOT_REACHED = "This did not reach MESA. Check your internet connection and try again – if it keeps failing, reload the page.";

export async function callAction<T>(call: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await call();
  } catch (err) {
    // redirect() and notFound() inside an action travel as errors: Next.js handles them.
    if (String((err as { digest?: unknown } | null)?.digest ?? "").startsWith("NEXT_")) throw err;
    console.error("Action not reached:", err);
    return { ok: false, error: "failed", message: NOT_REACHED };
  }
}
