import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { appreciationEnabled } from "@/lib/features";
import { createSessionClient, getViewer } from "@/lib/supabase/session";
import { isSemesterId, semesterIdOf } from "@/lib/appreciation/semester";
import { familyStyle } from "@/lib/appreciation/colors";
import { loadWrapped } from "@/lib/together/load";
import { notesLine, wrappedKicker, wrappedTitle } from "@/lib/together/wrapped";

// GET /wrapped/image?semester=: the member's own Semester Wrapped as a
// 1080 × 1920 PNG for stories (members only, own data – wrapped_me() reads
// only the signed-in member). Rendered on the server with next/og; Lato from
// @fontsource (woff: satori reads no woff2). Never cached by others.
export const dynamic = "force-dynamic";

const FONT_DIR = join(/* turbopackIgnore: true */ process.cwd(), "node_modules/@fontsource/lato/files");
let fonts: Promise<{ name: string; data: ArrayBuffer; weight: 400 | 700 | 900; style: "normal" }[]> | null = null;
function loadFonts() {
  fonts ??= Promise.all(
    ([400, 700, 900] as const).map(async (weight) => {
      const buf = await readFile(join(FONT_DIR, `lato-latin-${weight}-normal.woff`));
      return { name: "Lato", data: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, weight, style: "normal" as const };
    })
  );
  return fonts;
}

export async function GET(request: Request) {
  if (!(await appreciationEnabled())) return new Response("Not found", { status: 404 });
  const viewer = await getViewer();
  if (!viewer?.accepted) return new Response("Please sign in", { status: 401 });
  const asked = new URL(request.url).searchParams.get("semester");
  const current = semesterIdOf(new Date());
  const semester = asked && isSemesterId(asked) && asked <= current ? asked : current;
  const w = await loadWrapped(await createSessionClient(), semester);
  if (!w.available) return new Response("Not open yet", { status: 404 });

  const stat = (value: number, label: string) => (
    <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
      <div style={{ display: "flex", fontSize: 112, fontWeight: 900, lineHeight: 1 }}>{value}</div>
      <div style={{ display: "flex", fontSize: 36, color: "#5E5A72", marginTop: 12 }}>{label}</div>
    </div>
  );

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#00AEEF", color: "#1D1B3A", fontFamily: "Lato", padding: "96px 80px", position: "relative" }}>
        <div style={{ position: "absolute", right: -170, top: -170, width: 560, height: 560, borderRadius: 9999, background: "#EC008C", display: "flex" }} />
        <div style={{ position: "absolute", right: 150, top: 300, width: 170, height: 170, borderRadius: 40, background: "#F47B20", transform: "rotate(14deg)", display: "flex" }} />
        <div style={{ position: "absolute", left: -90, bottom: 260, width: 220, height: 220, borderRadius: 9999, background: "#7AC143", display: "flex" }} />
        <div style={{ display: "flex", fontSize: 40, fontWeight: 900, letterSpacing: 4, textTransform: "uppercase" }}>{wrappedKicker(w.semester.label)}</div>
        <div style={{ display: "flex", fontSize: 128, fontWeight: 900, lineHeight: 1.02, marginTop: 28, maxWidth: 720 }}>{wrappedTitle(w.first_name)}</div>
        <div style={{ display: "flex", flexDirection: "column", background: "#FFFFFF", borderRadius: 56, padding: 56, marginTop: 72, gap: 44 }}>
          <div style={{ display: "flex", gap: 40 }}>
            {stat(w.events_count, w.events_count === 1 ? "event you helped make" : "events you helped make")}
            {stat(w.people_worked_with, w.people_worked_with === 1 ? "person you worked with" : "people you worked with")}
          </div>
          {w.first_time_oc ? (
            <div style={{ display: "flex", flexDirection: "column", borderTop: "3px solid #ECE8F1", paddingTop: 40 }}>
              <div style={{ display: "flex", fontSize: 30, fontWeight: 700, color: "#5E5A72", textTransform: "uppercase", letterSpacing: 2 }}>Your first time as OC</div>
              <div style={{ display: "flex", fontSize: 56, fontWeight: 900, marginTop: 10 }}>{w.first_time_oc.title}</div>
            </div>
          ) : null}
          {w.events.length ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              <div style={{ display: "flex", fontSize: 30, fontWeight: 700, color: "#5E5A72", textTransform: "uppercase", letterSpacing: 2 }}>Your patches</div>
              <div style={{ display: "flex", gap: 16 }}>
                {w.events.slice(0, 12).map((e, i) => (
                  <div key={i} style={{ flex: 1, height: 96, borderRadius: 22, background: familyStyle(e.family).color, display: "flex" }} />
                ))}
              </div>
            </div>
          ) : null}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 32, background: "#1D1B3A", color: "#FFFFFF", borderRadius: 56, padding: "44px 52px", marginTop: 40 }}>
          <svg width="80" height="80" viewBox="0 0 24 24">
            <path fill="#EC008C" d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z" />
          </svg>
          <div style={{ display: "flex", fontSize: 40, lineHeight: 1.35, flex: 1 }}>{notesLine(w.notes_received, w.notes_from_participants)}</div>
        </div>
        <div style={{ display: "flex", marginTop: "auto", fontSize: 36, fontWeight: 700, justifyContent: "space-between" }}>
          <span>ESN MESA</span>
          <span>Made together.</span>
        </div>
      </div>
    ),
    { width: 1080, height: 1920, fonts: await loadFonts(), headers: { "Cache-Control": "private, no-store" } }
  );
}
