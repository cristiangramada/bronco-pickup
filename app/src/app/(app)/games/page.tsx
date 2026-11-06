import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Eyebrow } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Notice } from "@/components/ui/feedback";
import { Icon } from "@/components/ui/icon";

export const metadata: Metadata = { title: "Discover games" };

export default function DiscoverPage() {
  return (
    <>
      <PageHeader
        eyebrow="On campus"
        title="Find your next game."
        description="Browse upcoming pickup games around Cal Poly Pomona and join a group that fits your schedule."
        actions={
          <ButtonLink href="/games/new">
            <Icon name="plus" /> Host a game
          </ButtonLink>
        }
      />

      <section
        aria-labelledby="hero-heading"
        className="relative mb-6 grid min-h-[220px] overflow-hidden rounded-[28px] bg-[#113e35] text-white shadow-lift md:grid-cols-[1.15fr_.85fr]"
      >
        <div className="relative z-10 self-center p-[clamp(28px,5vw,58px)]">
          <Eyebrow tone="light">Bronco Pickup</Eyebrow>
          <h2 id="hero-heading" className="mt-3 mb-4 max-w-[560px] text-[clamp(2rem,4.5vw,4.1rem)] leading-[.97] font-extrabold tracking-[-0.055em]">
            Meet your match on campus.
          </h2>
          <p className="max-w-[560px] leading-relaxed text-white/80">
            Create a game, set the vibe and skill level, and let other Broncos join until it is full.
          </p>
        </div>
        <div className="relative min-h-[170px] overflow-hidden bg-[#cb7250] md:min-h-[220px]" aria-hidden>
          <div className="absolute inset-[8%] rounded-lg border-[3px] border-white/80 bg-[linear-gradient(90deg,transparent_49.6%,rgba(255,255,255,.78)_49.6%,rgba(255,255,255,.78)_50.4%,transparent_50.4%)]" />
          <div className="absolute top-[18%] left-[24%] size-[104px] -rotate-[18deg] rounded-full bg-[radial-gradient(circle_at_35%_32%,#eaff77_0_13%,#b6d640_14%_100%)] shadow-[0_22px_24px_rgba(48,30,17,.22)]" />
        </div>
      </section>

      <section aria-labelledby="upcoming-heading">
        <div className="mt-8 mb-4">
          <h2 id="upcoming-heading" className="text-2xl font-bold tracking-tight">
            Upcoming games
          </h2>
          <p className="mt-1 text-sm text-muted">Search and filters by sport, date, location, skill, atmosphere and open spots.</p>
        </div>
        <Notice tone="warning" title="Game listings are not connected yet" live={false}>
          <p>
            Discovery, search and filters will list real games from the database in Stage 6 (FR-03, FR-04). Until then no games are listed
            here, but games you create are saved and open on their own page.{" "}
            <Link href="/preview" className="font-bold underline underline-offset-2">
              View the design preview
            </Link>{" "}
            to see the card layout with labeled sample data.
          </p>
        </Notice>
        <div className="mt-5">
          <EmptyState title="No games to show yet" action={<ButtonLink href="/games/new" variant="secondary">Create a game</ButtonLink>}>
            <p>Once game listings are connected, upcoming games will appear here.</p>
          </EmptyState>
        </div>
      </section>
    </>
  );
}
