import type { Metadata } from "next";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { appreciationEnabled } from "@/lib/features";
import { createSessionClient, getViewer } from "@/lib/supabase/session";
import { loadMyVisibility } from "@/lib/appreciation/visibility";
import { ROLE_LABELS } from "@/lib/roles";
import { Card, CardContent, PageHeader } from "@/components/ui";
import { Avatar } from "@/components/sugar/RecipientCombobox";
import { ProfileVisibility } from "@/components/sugar/ProfileVisibility";

export const metadata: Metadata = { title: "Profile" };

// The member's profile (appreciation M1): who they are in the app and,
// at #visibility, whether their notes may appear on the website – the same
// setting as the first-start step, saved on change (round 2026-12-19: the
// Quilt, Constellation and show mode are gone).
export default async function ProfilePage() {
  if (!(await appreciationEnabled())) notFound();
  const viewer = (await getViewer())!;
  const visibility = await loadMyVisibility(await createSessionClient());
  if (!visibility) notFound();
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Profile" />
      <Card>
        <CardContent className="flex items-center gap-4 pt-5">
          <Avatar name={viewer.name} size={56} />
          <div className="min-w-0">
            <p className="text-lg font-bold text-gray-900">{viewer.name}</p>
            <p className="truncate text-sm text-gray-600">{viewer.email}</p>
            <p className="mt-1 text-sm font-medium text-esn">{viewer.roles.length ? viewer.roles.map((r) => ROLE_LABELS[r]).join(" · ") : "Member"}</p>
          </div>
        </CardContent>
      </Card>
      <section id="visibility" aria-labelledby="visibility-title" className="scroll-mt-20 space-y-3">
        <div>
          <h2 id="visibility-title" className="text-lg font-bold text-gray-900">
            Appreciation &amp; visibility
          </h2>
          <p className="text-sm text-gray-600">
            Whether thank-you notes to or from you may appear on our website. Your notes on your{" "}
            <Link href="/sugar" className="font-medium text-esn hover:underline">
              Sugar Board
            </Link>{" "}
            keep their own public or private choice.
          </p>
        </div>
        <ProfileVisibility name={viewer.name.split(/\s+/)[0] || viewer.name} initial={{ quilt: visibility.quilt, constellation: visibility.constellation, screens: visibility.screens }} />
      </section>
    </div>
  );
}
