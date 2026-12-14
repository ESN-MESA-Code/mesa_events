// Who may watch which show (spec "Show mode"): a public audience needs a
// valid signed link (lib/together/showLink.ts) and gets only show_data's
// public-audience data, fetched with the anon key – never the visitor's
// session, even when a member opens the link; members-only needs a signed-in
// member who accepted the rules. Checked before any data is loaded, by the
// page (/show) and its refresh route (/show/data). Server only.
import { createClient } from "@supabase/supabase-js";
import { featureEnabledInDb, featureOverride } from "@/lib/features";
import { appreciationEnabled } from "@/lib/features";
import { createSessionClient, getViewer } from "@/lib/supabase/session";
import { loadShow, type ShowData } from "@/lib/together/load";
import { parseShowSettings, showQuery, type ShowSettings } from "@/lib/together/show";
import { verifyShowLink } from "@/lib/together/showLink";
import type { Database } from "@/types/database";
import { countryName } from "@/lib/countries";

type Params = URLSearchParams | Record<string, string | string[] | undefined>;

export type ShowAccess =
  | { ok: true; settings: ShowSettings; data: ShowData; expiresAt: number | null; query: string; countryNames: Record<string, string> }
  | { ok: false; reason: "expired" | "invalid" | "signin" | "off"; query: string };

function anonClient() {
  return createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** English names of the countries on the Countries slide (computed here: the list stays out of the browser bundle). */
function names(data: ShowData): Record<string, string> {
  return Object.fromEntries(data.country_totals.filter((c) => c.code !== "other").map((c) => [c.code, countryName(c.code)]));
}

export async function showAccess(params: Params): Promise<ShowAccess> {
  const settings = parseShowSettings(params);
  const query = showQuery(settings);
  if (settings.audience === "public") {
    const check = verifyShowLink(params);
    if (!check.ok) return { ok: false, reason: check.reason === "expired" ? "expired" : "invalid", query };
    const anon = anonClient();
    if (featureOverride("appreciation") === false || !(await featureEnabledInDb(anon, "appreciation"))) return { ok: false, reason: "off", query };
    const data = await loadShow(anon, "public", check.settings.window);
    return { ok: true, settings: check.settings, data, expiresAt: check.expiresAt, query, countryNames: names(data) };
  }
  const viewer = await getViewer();
  if (!viewer || !viewer.accepted) return { ok: false, reason: "signin", query };
  if (!(await appreciationEnabled())) return { ok: false, reason: "off", query };
  const data = await loadShow(await createSessionClient(), "members", settings.window);
  return { ok: true, settings, data, expiresAt: null, query, countryNames: names(data) };
}
