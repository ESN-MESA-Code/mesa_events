import type { Metadata } from "next";
import Link from "next/link";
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
// at #visibility, how visible they are on the Quilt, the Constellation and
// screens – the same sliders as the first-start step, saved on change.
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
            Where your name may appear on the Semester Quilt, the Constellation map and the screens of show mode. Your notes on your{" "}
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
