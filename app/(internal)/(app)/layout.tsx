import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Nav, { BottomTabs } from "@/components/Nav";
import { HoverLink } from "@/components/HoverLink";
import { PageFrame } from "@/components/PageFrame";
import { BrandMark } from "@/components/BrandMark";
import { createSessionClient, getViewer } from "@/lib/supabase/session";
import { ProfileMenu } from "@/components/ProfileMenu";
import { AppFeedbackButton } from "@/components/AppFeedbackButton";
import { navItems } from "@/lib/nav";
import { volunteerForms } from "@/lib/eventStatus";
import { ROLE_LABELS } from "@/lib/roles";
import { appreciationEnabled } from "@/lib/features";
import { loadMyVisibility } from "@/lib/appreciation/visibility";
import { firstStartStep, welcomeHref } from "@/lib/appreciation/onboarding";
import { loadSugarUnread } from "@/lib/sugar/load";
import { MissionBar } from "@/components/academy/MissionBar";

// The member area. proxy.ts already sent signed-out visitors to /login and
// members who have not accepted the rules to /confidentiality. New members see
// the first-start steps first (/welcome, outside this layout – it cannot
// loop). With the appreciation features on, the Sugar item carries the unread
// count; sugar is given on the Sugar page, and the @modal slot shows
// /sugar/new as a dialog over the current page.
export default async function AppLayout({ children, modal }: { children: React.ReactNode; modal: React.ReactNode }) {
  const [viewer, appreciation] = await Promise.all([getViewer(), appreciationEnabled()]);
  if (!viewer) redirect("/login");
  if (!viewer.accepted) redirect("/confidentiality");
  const supabase = appreciation ? await createSessionClient() : null;
  const [forms, visibility, unread] = await Promise.all([
    volunteerForms(viewer.id),
    supabase ? loadMyVisibility(supabase).catch(() => null) : null,
    supabase ? loadSugarUnread(supabase).catch(() => ({ unread: 0, pending: 0 })) : null,
  ]);
  if (firstStartStep(appreciation, visibility, viewer.startChosen)) redirect(welcomeHref((await headers()).get("x-pathname")));
  const nav = navItems(viewer.roles, { open: forms.length > 0, submitted: forms.every((f) => f.submittedAt) }, unread);

  const initials = viewer.name
    .split(/[\s.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

  return (
    <>
      {/* Keyboard users pass the bar's dozen links with one press (2026-12-26). */}
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-semibold focus:text-esn focus:shadow-lg">
        Skip to content
      </a>
      {/* One bar (shell redesign 2026-11-04): brand, the navigation on wide screens, the profile. Phones get the tab bar at the bottom.
          Slimmer since 2026-12-20: a smaller mark without "Events", so it no longer outweighs the navigation. */}
      <header className="bg-esn text-white shadow-sm">
        <div className="max-w-6xl mx-auto px-4 h-12 flex items-center gap-4 xl:gap-6">
          <HoverLink href="/" className="flex shrink-0 items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white" aria-label="ESN MESA Events – home">
            <BrandMark size="sm" />
          </HoverLink>
          <Nav nav={nav} />
          {/* No Google profile picture: loading it would show Google the member's IP address. */}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {/* Feedback on the app (round 2026-12-20): a quiet icon beside the profile, on every page. */}
            <AppFeedbackButton />
            <span className="flex" title={`Signed in as ${viewer.email}`}>
              <ProfileMenu
                profileHref={appreciation ? "/profile" : undefined}
                name={viewer.name}
                email={viewer.email}
                roles={viewer.roles.length ? viewer.roles.map((r) => ROLE_LABELS[r]).join(" · ") : "Member"}
                initials={initials}
              />
            </span>
          </div>
        </div>
      </header>
      <main id="content" tabIndex={-1} className="max-w-6xl mx-auto px-3 sm:px-4 py-6 sm:py-8 focus:outline-none">
        <PageFrame>{children}</PageFrame>
      </main>
      {/* MESA Academy: the floating guide through a mission's tasks and questions (browser-only, renders nothing otherwise). */}
      <MissionBar />
      {appreciation && modal}
      <BottomTabs nav={nav} />
    </>
  );
}
