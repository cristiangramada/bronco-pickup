import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { discoverGames } from "@/application/discovery";
import { PageHeader } from "@/components/layout/page-header";
import { RefreshOnFocus } from "@/components/layout/refresh-on-focus";
import { Eyebrow } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { LoadingBlock, Notice } from "@/components/ui/feedback";
import { Icon } from "@/components/ui/icon";
import { createDiscoveryRepository } from "@/data/discovery-repository";
import { createServerDataClient } from "@/data/supabase-server";
import { campusToday } from "@/domain/campus-local-time";
import { filtersToSearchParams, PARAM_LABELS, parseDiscoveryParams } from "@/domain/discovery-rules";
import { DiscoveryFilterForm } from "@/features/discovery/discovery-filters";
import { DiscoveryResults } from "@/features/discovery/discovery-results";
import { RememberDiscoverySearch } from "@/features/discovery/last-search";

export const metadata: Metadata = { title: "Discover games" };

/**
 * Public discovery (FR-03, FR-04): upcoming active games from list_games, with search, five filters
 * and keyset pages, all held in the URL. Visitors see counts only (A03).
 */
export default function DiscoverPage({ searchParams }: PageProps<"/games">) {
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
        className="relative mb-6 grid min-h-[200px] overflow-hidden rounded-[28px] bg-[#113e35] text-white shadow-lift md:grid-cols-[1.15fr_.85fr]"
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
        <div className="relative min-h-[150px] overflow-hidden bg-[#cb7250] md:min-h-[200px]" aria-hidden>
          <div className="absolute inset-[8%] rounded-lg border-[3px] border-white/80 bg-[linear-gradient(90deg,transparent_49.6%,rgba(255,255,255,.78)_49.6%,rgba(255,255,255,.78)_50.4%,transparent_50.4%)]" />
          <div className="absolute top-[18%] left-[24%] size-[104px] -rotate-[18deg] rounded-full bg-[radial-gradient(circle_at_35%_32%,#eaff77_0_13%,#b6d640_14%_100%)] shadow-[0_22px_24px_rgba(48,30,17,.22)]" />
        </div>
      </section>

      <section aria-labelledby="upcoming-heading">
        <div className="mt-8 mb-4">
          <h2 id="upcoming-heading" className="text-2xl font-bold tracking-tight">
            Upcoming games
          </h2>
          <p className="mt-1 text-sm text-muted">
            Times are campus time. Open spots are a live count; a spot is yours only once joining is confirmed.
          </p>
        </div>
        <Suspense fallback={<LoadingBlock label="Loading games…" rows={3} />}>
          <Discovery searchParams={searchParams} />
        </Suspense>
      </section>
    </>
  );
}

async function Discovery({ searchParams }: Pick<PageProps<"/games">, "searchParams">) {
  const parsed = parseDiscoveryParams(await searchParams);
  // Request time only, never a prerender (Cache Components): the session and campus "today" depend on it.
  await connection();
  const repo = createDiscoveryRepository(await createServerDataClient());
  const result = await discoverGames(repo, parsed.filters, parsed.cursor);
  const search = filtersToSearchParams(parsed.filters, result.ok && !result.cursorReset ? parsed.cursor : null).toString();
  const ignored = parsed.invalid.filter((p) => p !== "cursor");

  return (
    <div className="grid gap-4">
      <RefreshOnFocus />
      <RememberDiscoverySearch search={search} />
      <DiscoveryFilterForm filters={parsed.filters} today={campusToday(new Date())} />
      {ignored.length > 0 ? (
        <Notice tone="warning" title="Some filters in this link weren't recognized">
          <p>
            Not applied: {ignored.map((p) => PARAM_LABELS[p]).join(", ")}. Choose them again from the filters.
          </p>
        </Notice>
      ) : null}
      {result.ok && result.cursorReset ? (
        <Notice tone="info" title="Showing the first page">
          <p>That page link doesn&apos;t match these filters any more, so the results start from the beginning.</p>
        </Notice>
      ) : null}
      <DiscoveryResults result={result} filters={parsed.filters} />
    </div>
  );
}
