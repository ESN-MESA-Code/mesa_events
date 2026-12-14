// What the Quilt shows about one event (the 330 px panel on desktop, below
// the grid on tablets, the bottom sheet on phones): category, name, date,
// who organised and helped (hidden members only as "+1 more helper"), the
// most-reacted public sugar note about it, how many came and from how many
// countries, and the link to the event's page. No per-person counts.
import Link from "next/link";
import { ArrowRight, Users } from "lucide-react";
import { FAMILY_STYLES, type Family, type FamilyStyle } from "@/lib/appreciation/colors";
import { cameLabel, moreLabel, nameChips, type QuiltPatch } from "@/lib/together/quilt";

function Chips({ people, role }: { people: QuiltPatch["oc"]; role: "oc" | "helper" }) {
  const { names, more } = nameChips(people);
  if (!names.length && !more) return <p className="text-sm text-[#5E5A72]">{role === "oc" ? "No organiser recorded" : "No helpers this time"}</p>;
  const chip = role === "oc" ? "bg-[#1D1B3A] text-white font-semibold" : "bg-[#F1EEF6] text-[#1D1B3A]";
  return (
    <ul className="flex flex-wrap gap-1.5">
      {names.map((n, i) => (
        <li key={`${n}-${i}`} className={`rounded-full px-3 py-1.5 text-[13px] ${chip}`}>
          {n}
        </li>
      ))}
      {more > 0 && <li className="rounded-full border border-dashed border-[#B9B5CC] px-3 py-1.5 text-[13px] text-[#5E5A72]">{moreLabel(more, role)}</li>}
    </ul>
  );
}

export function PatchDetail({ patch, headingLevel = 2, palette = FAMILY_STYLES }: { patch: QuiltPatch; headingLevel?: 2 | 3; palette?: Record<Family, FamilyStyle> }) {
  const style = palette[patch.family];
  const H = headingLevel === 2 ? "h2" : "h3";
  const L = headingLevel === 2 ? "h3" : "h4";
  return (
    <div className="flex flex-col gap-4" data-testid="quilt-detail">
      <div className="flex flex-col gap-1.5">
        <span className="self-start rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: style.color, color: style.text }}>
          {style.label}
          {patch.category && patch.category !== style.label ? ` · ${patch.category}` : ""}
        </span>
        <H className="text-2xl font-bold leading-tight text-[#1D1B3A]">{patch.title}</H>
        <p className="text-sm text-[#5E5A72]">{patch.dateLabel}</p>
      </div>
      <section className="flex flex-col gap-2">
        <L className="text-xs font-semibold uppercase tracking-wider text-[#5E5A72]">Organised by</L>
        <Chips people={patch.oc} role="oc" />
      </section>
      <section className="flex flex-col gap-2">
        <L className="text-xs font-semibold uppercase tracking-wider text-[#5E5A72]">Helped by</L>
        <Chips people={patch.helpers} role="helper" />
      </section>
      <p className="flex items-center gap-2 rounded-xl bg-[#F1EEF6] px-3 py-2.5 text-sm font-semibold text-[#1D1B3A]">
        <Users className="size-4 shrink-0" aria-hidden />
        {cameLabel(patch.checkins, patch.countries)}
      </p>
      {patch.topNote && (
        <figure className="flex flex-col gap-1.5 rounded-2xl bg-[#FBE3F1] p-3.5">
          <figcaption className="text-xs font-semibold text-[#B0006A]">From the sugar board</figcaption>
          <blockquote className="text-sm leading-relaxed text-[#1D1B3A]">“{patch.topNote.body}”</blockquote>
          <p className="text-xs text-[#5E5A72]">
            {patch.topNote.author_label}
            {patch.topNote.recipient_label ? ` → ${patch.topNote.recipient_label}` : ""}
          </p>
        </figure>
      )}
      {patch.slug && (
        <Link href={`/events/${patch.slug}`} className="inline-flex items-center gap-1 self-start text-sm font-semibold text-[#2E3192] underline-offset-4 hover:underline">
          Open the event page
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      )}
    </div>
  );
}
