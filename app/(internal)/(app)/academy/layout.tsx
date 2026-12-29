import { PageFrame } from "@/components/PageFrame";
import { AcademyNav } from "@/components/academy/client";

// MESA Academy (docs/academy/README.md): onboarding inside the member area.
export default function AcademyLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-testid="academy">
      <AcademyNav />
      <PageFrame within="/academy">{children}</PageFrame>
    </div>
  );
}
