"use client";

// The event's cover photo for the public website (2026-12-13): the Events
// and the Comms team upload, replace or remove it on the event page (not the
// OC since round 2026-12-19: the cover follows the ESN visual identity).
// The file goes straight to the public bucket event-covers, then
// setEventCover() makes it the cover (and removes the one it replaces).
import { useState } from "react";
import { ImagePlus, ImageOff } from "lucide-react";
import { buttonVariants } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { setEventCover } from "@/app/actions/covers";
import { supabase } from "@/lib/supabase/client";
import { COVER_BUCKET, COVER_TYPES, coverPath, coverProblem, coverPublicUrl, type CoverType } from "@/lib/covers";
import { cn } from "@/lib/utils";

export function EventCover({ eventId, path, listed }: { eventId: string; path: string | null; listed: boolean }) {
  const { run, pending, error, setError, confirm } = useAction();
  const [uploading, setUploading] = useState(false);
  const url = path ? coverPublicUrl(path) : null;
  const busy = pending || uploading;

  async function upload(file: File) {
    setError(null);
    const problem = coverProblem(file);
    if (problem) return setError(problem);
    setUploading(true);
    const next = coverPath(eventId, file.type as CoverType);
    const { error: e } = await supabase.storage.from(COVER_BUCKET).upload(next, file, { contentType: file.type, cacheControl: "31536000" });
    setUploading(false);
    if (e) return setError(`Upload failed: ${e.message}`);
    run(setEventCover, { event_id: eventId, path: next }, undefined, path ? "Cover photo replaced." : "Cover photo added.");
  }

  return (
    <div className="space-y-3 text-sm" data-testid="event-cover">
      <p className="text-gray-700">
        Shown on the event&apos;s card and page on the public website.{" "}
        <span className="font-semibold text-gray-900">Only photos everyone shown agreed to</span>.
      </p>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- a preview of the public file as it is
        <img src={url} alt="Cover photo of the event" className="aspect-[4/5] w-full max-w-56 rounded-xl border border-gray-200 object-cover" data-testid="event-cover-image" />
      ) : (
        <p className="flex items-center gap-2 rounded-xl border border-dashed border-gray-300 px-3 py-4 text-gray-600">
          <ImageOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          No cover yet – the website shows the category colour.
        </p>
      )}
      {!listed && <p className="text-xs text-gray-600">The event appears on the website once its description is approved.</p>}
      <div className="flex flex-wrap items-center gap-2">
        <label className={cn(buttonVariants({ size: "sm", variant: "outline" }), "min-h-9 cursor-pointer gap-1.5", busy && "pointer-events-none opacity-50")}>
          <ImagePlus className="h-4 w-4" aria-hidden="true" />
          {path ? "Replace the photo" : "Upload a cover photo"}
          <input
            aria-label={path ? "Replace the cover photo" : "Upload a cover photo"}
            type="file"
            accept={Object.keys(COVER_TYPES).join(",")}
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) upload(file);
            }}
          />
        </label>
        {path && (
          <button
            type="button"
            disabled={busy}
            className={buttonVariants({ size: "sm", variant: "ghost" })}
            onClick={async () => {
              if (await confirm({ title: "Remove the cover photo?", body: "The website shows the category colour instead.", confirmLabel: "Remove", danger: true }))
                run(setEventCover, { event_id: eventId, path: "" }, undefined, "Cover photo removed.");
            }}
          >
            Remove
          </button>
        )}
        {busy && <span className="text-xs text-gray-500">{uploading ? "Uploading…" : "Saving…"}</span>}
      </div>
      <p className="text-xs text-gray-500">JPG, PNG, WebP or AVIF up to 5 MB; portrait (4:5) works best. Changes show on the website within 10 minutes.</p>
      {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
    </div>
  );
}
