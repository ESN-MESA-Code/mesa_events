import { Bike, Camera, Coffee, Landmark, MountainSnow, PartyPopper, type LucideIcon } from "lucide-react";
import Image from "next/image";
import type { SitePhoto, SiteTone } from "@/content/site/photos";
import type { SiteFamily } from "@/lib/public-data";
import { familyColour } from "@/lib/site/format";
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
export async function Photo({ photo, sizes, priority = false, overlay = false, className, credit = true, slotIcon = false, slotTone, wholeClassName }: { photo: SitePhoto; sizes: string; priority?: boolean; overlay?: boolean; className?: string; credit?: boolean; slotIcon?: boolean; /** placeholder colour where the photo's own would merge with its surroundings */ slotTone?: SiteTone; /** where a `whole` picture sits, when something covers part of the field */ wholeClassName?: string }) {
  const exists = photoExists(photo.src);
  if (!exists) return <PhotoSlot tone={slotTone ?? photo.tone} label={photo.src.replace("/site/photos/", "")} className={className} icon={slotIcon} />;
  if (photo.whole) {
    return (
      <div className={cn("relative isolate overflow-hidden", TONE_BG[slotTone ?? photo.tone], className)}>
        <div className={cn("absolute inset-5 sm:inset-6", wholeClassName)}>
          <Image src={photo.src} alt={photo.alt} fill sizes="(min-width: 640px) 700px, 100vw" preload={priority} fetchPriority={priority ? "high" : undefined} className="object-contain" />
        </div>
      </div>
    );
  }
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

/** The empty photo slot: a flat field in the slot's ESN colour (decorative; VIM: flat colour fields). */
export function PhotoSlot({ tone, label, className, icon = false }: { tone: SiteTone; label?: string; className?: string; icon?: boolean }) {
  return (
    <div aria-hidden="true" data-photo-slot={label} className={cn("relative isolate flex items-center justify-center overflow-hidden", TONE_BG[tone], className)}>
      {icon && <Camera className="size-12 text-paper/80" strokeWidth={1.5} />}
      {SHOW_SLOT_LABELS && label && <span className="absolute right-3 top-3 rounded-full bg-paper/90 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-ink">photo · {label}</span>}
    </div>
  );
}

const FAMILY_ICON: Record<SiteFamily, LucideIcon> = { party: PartyPopper, trip: MountainSnow, culture: Landmark, sport: Bike, social: Coffee };

/**
 * An event cover from site_events.cover_image_url (validated to be on the
 * Supabase storage origin), optimised through next/image – the browser
 * never talks to storage directly. Without a cover: the category's colour
 * and icon, never an empty box.
 */
export function EventCover({ url, alt, family, sizes, priority = false, className }: { url: string | null; alt: string; family: SiteFamily | null; sizes: string; priority?: boolean; className?: string }) {
  const { bg } = familyColour(family);
  if (!url) {
    const Icon = FAMILY_ICON[family ?? "social"];
    return (
      <div aria-hidden="true" className={cn("relative isolate flex items-center justify-center overflow-hidden", className)} style={{ backgroundColor: bg }}>
        <Icon className="size-[34%] max-h-28 max-w-28 text-paper" strokeWidth={1.4} />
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
