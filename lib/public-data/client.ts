import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// The website's only database connection: the anon key, no session, no
// cookies – it can read what an anonymous visitor may read, i.e. the site_*
// views. Responses join Next.js's data cache for the pages' revalidation
// period, and a slow database never holds up a build for long.

export const REVALIDATE_SECONDS = 600;
const TIMEOUT_MS = 8000;

let client: SupabaseClient | null | undefined;

export function publicClient(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    console.warn("[public-data] NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY missing – the website renders without data");
    client = null;
    return client;
  }
  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init) => {
        // Never "no-store": that would make the static pages dynamic.
        const rest: RequestInit = { ...init };
        delete rest.cache;
        return fetch(input, {
          ...rest,
          signal: init?.signal ?? AbortSignal.timeout(TIMEOUT_MS),
          next: { revalidate: REVALIDATE_SECONDS, tags: ["public-site"] },
        } as RequestInit);
      },
    },
  });
  return client;
}
