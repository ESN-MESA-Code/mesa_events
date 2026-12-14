import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { appreciationEnabled } from "@/lib/features";
import { semesterIdOf, semesterLabel } from "@/lib/appreciation/semester";
import { getViewer } from "@/lib/supabase/session";
import { ShowSetup } from "@/components/together/show/ShowSetup";

export const metadata: Metadata = { title: "Show mode" };

// /show/setup (executives, appreciation M4): set up the website's Together
// page as a slideshow for the projector and start it (/show, app/(internal)/show/page.tsx) or copy its link.
export default async function ShowSetupPage() {
  if (!(await appreciationEnabled())) notFound();
  if (!(await getViewer())?.roles.includes("executive")) notFound();
  return (
    <div className="-mx-3 -my-6 bg-[#F6F3EE] px-4 py-6 text-[#1D1B3A] sm:mx-0 sm:my-0 sm:rounded-3xl sm:p-8 lg:px-14 lg:py-10">
      <div className="mb-7 flex flex-col gap-1.5">
        <Link href="/sugar" className="inline-flex items-center gap-1 self-start text-sm text-[#5E5A72] hover:text-[#1D1B3A]">
          <ArrowLeft className="size-4" aria-hidden />
          Sugar
        </Link>
        <h1 className="text-3xl font-bold">Present Together</h1>
        <p className="text-[15px] text-[#5E5A72]">Our website’s Together page as a looping slideshow for the projector. Set it up, press Start, and let it run.</p>
      </div>
      <ShowSetup semesterLabel={semesterLabel(semesterIdOf(new Date()))} />
    </div>
  );
}
