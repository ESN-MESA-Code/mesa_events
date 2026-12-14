import { GlowField } from "@/components/site/GlowField";
import { ArrowLink, ButtonLink } from "@/components/site/ui";

export default function SiteNotFound() {
  return (
    <GlowField tone="blue" data-testid="site-not-found">
      <div className="site-container flex flex-col items-start gap-6 py-20 sm:py-32">
        <p className="eyebrow text-blue">404</p>
        <h1 className="display max-w-[16ch] text-[44px] leading-[1.02] text-blue sm:text-[64px]">This page does not exist.</h1>
        <p className="max-w-[50ch] text-[18px]">It may have moved with our new website. Here is where most people want to go:</p>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/events">See upcoming events</ButtonLink>
          <ButtonLink href="/" variant="outline-dark">
            Home
          </ButtonLink>
        </div>
        <ArrowLink href="/faq">FAQ for incomings</ArrowLink>
      </div>
    </GlowField>
  );
}
