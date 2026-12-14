// "View as list": the Quilt's data as a chronological list (accessibility),
// with the same names, hidden members as "+1 more helper", and totals only.
import Link from "next/link";
import { familyStyle } from "@/lib/appreciation/colors";
import { cameLabel, moreLabel, nameChips, type QuiltLayout, type QuiltPatch } from "@/lib/together/quilt";

function People({ people, role }: { people: QuiltPatch["oc"]; role: "oc" | "helper" }) {
  const { names, more } = nameChips(people);
  const parts = [...names, ...(more ? [moreLabel(more, role)] : [])];
  return <>{parts.length ? parts.join(", ") : "nobody recorded"}</>;
}

export function QuiltList({ layout }: { layout: QuiltLayout }) {
  if (!layout.patches.length) return <p className="rounded-2xl bg-white p-6 text-sm text-[#5E5A72]">No events in this semester yet.</p>;
  return (
    <ol className="flex flex-col gap-3" data-testid="quilt-list">
      {layout.patches.map((p) => {
        const st = familyStyle(p.family);
        return (
          <li key={p.id} className="flex gap-4 rounded-2xl bg-white p-4 text-[#1D1B3A]" data-testid="quilt-list-item" data-event={p.id}>
            <span aria-hidden className="mt-1 h-10 w-2 shrink-0 rounded-full" style={{ background: st.color }} />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="text-base font-bold">
                  <Link href={`/events/${p.id}`} className="hover:underline">
                    {p.title}
                  </Link>
                </h2>
                <span className="text-sm text-[#5E5A72]">
                  {p.dateLabel} · Week {p.week} · {st.label}
                </span>
              </div>
              <p className="text-sm">
                <span className="font-semibold">Organised by </span>
                <People people={p.oc} role="oc" />
              </p>
              <p className="text-sm">
                <span className="font-semibold">Helped by </span>
                <People people={p.helpers} role="helper" />
              </p>
              <p className="text-sm text-[#5E5A72]">{cameLabel(p.checkins, p.countries)}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
