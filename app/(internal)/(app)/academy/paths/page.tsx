import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getViewer } from "@/lib/supabase/session";
import { PATHS, recommendedPaths } from "@/lib/academy/paths";
import { ROLE_LABELS } from "@/lib/roles";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Choose your path – MESA Academy" };

// After the five missions: one path per role. The viewer's own come first;
// the others stay one tap away, so nobody gets every role's material at once.
export default async function PathsPage() {
  const viewer = (await getViewer())!;
  const mine = recommendedPaths(viewer.roles);
  const others = PATHS.filter((p) => !mine.includes(p));
  const roles = viewer.roles.map((r) => ROLE_LABELS[r]).join(", ");
  const card = (p: (typeof PATHS)[number], recommended: boolean) => (
    <li key={p.id}>
      <Link
        href={`/academy/paths/${p.id}`}
        className="group flex h-full flex-col rounded-2xl border border-gray-200 bg-white p-5 shadow-card transition-[box-shadow,transform] hover:-translate-y-0.5 hover:shadow-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:hover:translate-y-0"
        data-testid={`path-${p.id}`}
      >
        <span className="text-3xl" aria-hidden="true">
          {p.emoji}
        </span>
        <span className="mt-2 text-lg font-bold text-gray-900">{p.title}</span>
        <span className="mt-1 text-sm text-gray-600">{p.forWho}</span>
        <span className="mt-auto flex items-center gap-1 pt-4 text-sm font-semibold text-esn">
          {recommended ? "Start this path" : "Have a look"}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
      </Link>
    </li>
  );
  return (
    <div>
      <PageHeader
        title="Choose your path"
        description="The five missions are for everyone. These paths go deeper for what you do in ESN MESA – they add to your team's own briefing, they don't replace it."
      />
      <section aria-labelledby="mine-title">
        <h2 id="mine-title" className="text-lg font-bold text-gray-900">
          Recommended for you
        </h2>
        <p className="mt-1 text-sm text-gray-600">{roles ? `From your roles in MESA: ${roles}.` : "Every member helps and organises – start with these two."}</p>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{mine.map((p) => card(p, true))}</ul>
      </section>
      {others.length > 0 && (
        <details className="mt-10 rounded-2xl border border-gray-200 bg-white/60 p-4 sm:p-5">
          <summary className="cursor-pointer font-semibold text-gray-900">Other teams’ paths ({others.length}) – curious how the rest of ESN MESA works?</summary>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{others.map((p) => card(p, false))}</ul>
        </details>
      )}
    </div>
  );
}
