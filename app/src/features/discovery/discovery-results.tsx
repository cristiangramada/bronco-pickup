import Link from "next/link";
import type { DiscoveryResult } from "@/application/discovery";
import { GameCard } from "@/components/games/game-card";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { EmptyState, Notice } from "@/components/ui/feedback";
import { Icon } from "@/components/ui/icon";
import { discoveryHref, hasActiveFilters, type DiscoveryFilters } from "@/domain/discovery-rules";

/**
 * One page of discovery results: count, cards, Previous/Next links (cursor in the URL, so pages are
 * linkable and Back works), or the empty/error state. Counts are the committed values at render
 * time; a displayed open spot is advisory until a join commits (join_game on the details page).
 */
export function DiscoveryResults({ result, filters }: { result: DiscoveryResult; filters: DiscoveryFilters }) {
  const filtered = hasActiveFilters(filters);

  if (!result.ok) {
    return (
      <Notice tone="error" title="Games couldn't be loaded">
        <p>{result.message}</p>
        <p className="mt-2">
          <Link href={discoveryHref(filters)} className="font-bold underline underline-offset-2">
            Try again
          </Link>
        </p>
      </Notice>
    );
  }

  const { page } = result;
  const countText =
    page.total === 0
      ? filtered
        ? "No games match"
        : "No upcoming games"
      : `${page.total} ${filtered ? (page.total === 1 ? "game matches" : "games match") : page.total === 1 ? "upcoming game" : "upcoming games"}`;

  return (
    <div className="grid gap-4">
      <p id="discovery-count" className="text-sm font-bold text-muted" aria-live="polite">
        {countText}
      </p>

      {page.items.length === 0 ? (
        !page.isFirstPage ? (
          <EmptyState icon="search" title="No more games on this page" action={<ButtonLink href={discoveryHref(filters)} variant="secondary">Go to the first page</ButtonLink>}>
            <p>Games may have started or filled up since this page link was made.</p>
          </EmptyState>
        ) : filtered ? (
          <EmptyState
            icon="search"
            title="No games match those filters"
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <ButtonLink href="/games" variant="secondary">
                  Clear filters
                </ButtonLink>
                <ButtonLink href="/games/new">
                  <Icon name="plus" /> Create a game
                </ButtonLink>
              </div>
            }
          >
            <p>Try another date or fewer filters, or host the game you want to play.</p>
          </EmptyState>
        ) : (
          <EmptyState icon="ball" title="No upcoming games yet" action={<ButtonLink href="/games/new"><Icon name="plus" /> Create a game</ButtonLink>}>
            <p>Be the first to host one. Games appear here as soon as they&apos;re published.</p>
          </EmptyState>
        )
      ) : (
        <ul className="grid gap-[18px] sm:grid-cols-2 xl:grid-cols-3" aria-labelledby="upcoming-heading">
          {page.items.map((game) => (
            <li key={game.id} className="flex min-w-0">
              <GameCard game={game} href={`/games/${game.id}`} />
            </li>
          ))}
        </ul>
      )}

      {page.prevCursor || page.nextCursor ? (
        <nav aria-label="Result pages" className="flex flex-wrap justify-between gap-3">
          {page.prevCursor ? (
            <Link href={discoveryHref(filters, page.prevCursor)} rel="prev" className={buttonClasses("secondary")}>
              <Icon name="back" /> Earlier games
            </Link>
          ) : (
            <span />
          )}
          {page.nextCursor ? (
            <Link href={discoveryHref(filters, page.nextCursor)} rel="next" className={buttonClasses("secondary")}>
              Later games <Icon name="arrow" />
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
