import Image from "next/image";
import type { SitePhoto, SiteTone } from "@/content/site/photos";
import { blurDataUrl, colourPlaceholder, isPrivateImageHost, photoExists, TONE_HEX } from "@/lib/site/photos";
import { cn } from "@/lib/utils";

const TONE_BG: Record<SiteTone, string> = { blue: "bg-blue", cyan: "bg-cyan", magenta: "bg-magenta", green: "bg-green", orange: "bg-orange" };

/** Dev only: which file a placeholder waits for. Production builds show the plain colour field. */
const SHOW_SLOT_LABELS = process.env.NODE_ENV !== "production";

/**
 * A photo slot (content/site/photos.ts) at the size its container gives it
 * (set the aspect ratio on `className`). next/image: AVIF/WebP, responsive
 * `sizes`, blur placeholder, lazy unless `priority` (preloaded, high fetch priority: the LCP image only).
 * `overlay`: the VIM colour overlay – desaturated photo under the slot's
 * colour (hero and banners). Without the file: a flat field in that colour.
 */
export async function Photo({ photo, sizes, priority = false, overlay = false, className, credit = true, slotIcon = true, slotTone }: { photo: SitePhoto; sizes: string; priority?: boolean; overlay?: boolean; className?: string; credit?: boolean; slotIcon?: boolean; /** placeholder colour where the photo's own would merge with its surroundings */ slotTone?: SiteTone }) {
  const exists = photoExists(photo.src);
  if (!exists) return <PhotoSlot tone={slotTone ?? photo.tone} label={photo.src.replace("/site/photos/", "")} className={className} icon={slotIcon} />;
  const blur = await blurDataUrl(photo.src, photo.tone);
  return (
    <div className={cn("relative isolate overflow-hidden", TONE_BG[photo.tone], className)}>
      <Image
        src={photo.src}
        alt={photo.alt}
        fill
        sizes={sizes}
        preload={priority}
        fetchPriority={priority ? "high" : undefined}
        placeholder="blur"
        blurDataURL={blur}
        className={cn("object-cover", overlay && "hero-photo")}
        style={{ objectPosition: photo.focus ? `${photo.focus.x}% ${photo.focus.y}%` : undefined }}
      />
      {credit && photo.credit && <span className="absolute bottom-2 right-3 text-[12px] font-bold text-paper [text-shadow:0_0_2px_#000]">Photo: {photo.credit}</span>}
    </div>
  );
}

/** The empty photo slot: a flat ESN colour field of the photo's shape (decorative). */
export function PhotoSlot({ tone, label, className, icon = true }: { tone: SiteTone; label?: string; className?: string; icon?: boolean }) {
  const light = tone === "blue" || tone === "magenta";
  return (
    <div aria-hidden="true" data-photo-slot={label} className={cn("relative overflow-hidden", TONE_BG[tone], className)}>
      {icon && (
      <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" className={cn("absolute bottom-4 left-4", light ? "text-paper/60" : "text-ink/40")}>
        <path d="M4 7.5h3l1.5-2h7l1.5 2h3v11H4z" />
        <circle cx="12" cy="13" r="3.5" />
      </svg>
      )}
      {SHOW_SLOT_LABELS && label && (
        <span className={cn("absolute right-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em]", light ? "bg-paper/20 text-paper" : "bg-ink/10 text-ink")}>photo · {label}</span>
      )}
    </div>
  );
}

/**
 * An event cover from site_events.cover_image_url (validated to be on the
 * Supabase storage origin), optimised through next/image – the browser
 * never talks to storage directly. Without a cover: the category colour
 * with the ESN star, never an empty box.
 */
export function EventCover({ url, alt, bg, sizes, priority = false, className }: { url: string | null; alt: string; bg: string; sizes: string; priority?: boolean; className?: string }) {
  if (!url) {
    return (
      <div aria-hidden="true" className={cn("relative flex items-center justify-center overflow-hidden", className)} style={{ backgroundColor: bg }}>
        {/* The star whole, flat, on a white disc so all four colours show on any field. */}
        <span className="flex aspect-square w-[38%] max-w-40 items-center justify-center rounded-full bg-paper">
          {/* eslint-disable-next-line @next/next/no-img-element -- the star file is used unchanged */}
          <img src="/pretzel.svg" alt="" width={2200} height={1823} className="w-[68%]" />
        </span>
      </div>
    );
  }
  return (
    <div className={cn("relative overflow-hidden", className)} style={{ backgroundColor: bg }}>
      <Image src={url} alt={alt} fill sizes={sizes} preload={priority} fetchPriority={priority ? "high" : undefined} unoptimized={isPrivateImageHost(url)} placeholder="blur" blurDataURL={colourPlaceholder(bg)} className="object-cover" />
    </div>
  );
}

export { TONE_HEX };
