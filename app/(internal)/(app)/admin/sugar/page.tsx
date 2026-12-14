import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { appreciationEnabled } from "@/lib/features";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { nowMs } from "@/lib/dates";
import { loadSugarAdminQueue } from "@/lib/sugar/load";
import { PageHeader } from "@/components/ui";
import { SugarQueue } from "@/components/sugar/SugarQueue";

export const metadata: Metadata = { title: "Sugar queue" };

// Board and HR (spec "Moderation", "/admin/sugar"): reported notes – the
// only place an anonymous author is shown – with the reasons, Keep or
// Remove; participant notes awaiting approval. Cards on phones, a table on
// wide screens.
export default async function SugarQueuePage() {
  if (!(await appreciationEnabled())) notFound();
  const viewer = await requirePageRole(["executive", "hr"], { page: "Sugar queue" });
  const items = await loadSugarAdminQueue(await createSessionClient());
  return (
    <div className="space-y-4">
      <PageHeader
        title="Sugar queue"
        description="Reported notes leave the boards until you decide. The author of an anonymous note is shown here only – keep it to yourselves."
      />
      <SugarQueue items={items} viewerId={viewer.id} now={nowMs()} />
    </div>
  );
}
