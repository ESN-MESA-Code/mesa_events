// The fake Drive's files (local and staging, 2026-12-21): the Docs the app
// writes into an event's workspace are shown here, so the export can be read
// without Google. Only in fake mode, only for signed-in members who can read
// the event the workspace belongs to.
import { NextResponse } from "next/server";
import { googleMode } from "@/lib/google";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createSessionClient, getViewer } from "@/lib/supabase/session";
import { escapeHtml } from "@/lib/description/template";
import { GOOGLE_DOC_MIME } from "@/lib/google/types";

const page = (title: string, body: string, note: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<meta name="robots" content="noindex">
<style>body{font:15px/1.55 system-ui,sans-serif;color:#171B2C;background:#F4F5FA;margin:0}main{max-width:760px;margin:24px auto;background:#fff;border:1px solid #E9EAF0;border-radius:16px;padding:32px 40px}
.bar{max-width:760px;margin:24px auto 0;font-size:13px;color:#697080;display:flex;gap:8px;align-items:center}.lock{background:#FFF4E5;color:#8A4B08;border-radius:999px;padding:2px 10px;font-weight:600}
table{border-collapse:collapse}td{border:1px solid #E9EAF0;padding:4px 10px;vertical-align:top}h1{font-size:26px}h2{margin-top:28px}</style></head>
<body><div class="bar"><span class="lock">🔒 Read-only</span><span>${escapeHtml(note)}</span></div><main>${body}</main></body></html>`;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (googleMode() !== "fake") return new NextResponse("Not found", { status: 404 });
  const viewer = await getViewer();
  if (!viewer) return new NextResponse("Please sign in.", { status: 401 });
  const { id } = await params;
  const admin = supabaseAdmin();
  const { data: file } = await admin.from("fake_drive_files").select("folder_id, file_name, mime_type, content").eq("id", id).maybeSingle();
  if (!file) return new NextResponse("Not found", { status: 404 });
  // Up the folders to the event's workspace (at most a few levels: copied material sits in a subfolder).
  let folder: string | null = file.folder_id;
  const session = await createSessionClient();
  for (let i = 0; folder && i < 4; i++) {
    // Whose folder it is only the app may look up; whether the viewer reads that event, the database says.
    const { data: owner } = await admin.from("event_workspaces").select("event_id").eq("folder_id", folder).or("drive_problem.is.null,drive_problem.neq.conflict").maybeSingle();
    const { data: ws } = owner ? await session.from("event_workspaces").select("event_id").eq("event_id", owner.event_id).maybeSingle() : { data: null };
    if (owner && !ws) break;
    if (ws) {
      const html =
        file.mime_type === GOOGLE_DOC_MIME && file.content
          ? file.content
          : `<h1>${escapeHtml(file.file_name)}</h1><p>A ${escapeHtml(file.mime_type)} file a member put into the workspace. In the fake Drive there is no content – in Google Drive it opens as usual.</p>`;
      return new NextResponse(page(file.file_name, html, "Fake Google Drive (local / staging) – in production this opens in Google Docs."), {
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'" },
      });
    }
    const { data: parent }: { data: { parent_id: string } | null } = await admin.from("fake_drive_folders").select("parent_id").eq("id", folder).maybeSingle();
    folder = parent?.parent_id ?? null;
  }
  return new NextResponse("Not found", { status: 404 });
}
