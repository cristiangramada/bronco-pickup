import Link from "next/link";
import type { MyGamesResult } from "@/application/my-games";
import { SignInLink } from "@/components/layout/sign-in-link";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { EmptyState, Notice } from "@/components/ui/feedback";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";
import { MY_GAMES_VIEW_LABELS, MY_GAMES_VIEWS, myGamesHref, type MyGamesView } from "@/domain/my-games-rules";
import { MyGameRow } from "./my-game-card";

/**
 * The My Games views (Upcoming / Hosting), the rows of one page, Previous/Next links, and the empty,
 * signed-out, refused and error states. Purely presentational: the result is the committed schedule
 * from loadMyGames at render time.
 */

const HEADINGS: Record<MyGamesView, string> = { upcoming: "Your upcoming games", hosting: "Games you're hosting" };

export function MyGamesViews({ current, counts }: { current: MyGamesView; counts?: Record<MyGamesView, number> }) {
  return (
    <nav aria-label="My Games views" className="mb-5">
      <ul className="flex flex-wrap gap-2">
        {MY_GAMES_VIEWS.map((view) => {
          const active = view === current;
          return (
            <li key={view}>
              <Link
                href={myGamesHref(view)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  // No colour transition: the active state should switch at once (and axe must never sample a half-faded colour).
                  "inline-flex min-h-11 items-center gap-2 rounded-full border px-[15px] py-2 font-bold",
                  active ? "border-brand bg-brand text-white" : "border-line bg-surface text-ink hover:bg-[#f7faf8]",
                )}
              >
                {MY_GAMES_VIEW_LABELS[view]}
                {/* A real space keeps the accessible name "Upcoming 2 games" (flex hides it visually). */}
                {counts ? " " : null}
                {counts ? (
                  <span className={cn("rounded-full px-2 py-0.5 text-xs", active ? "bg-white/20" : "bg-mint text-brand")}>
                    {counts[view]}
                    {" "}
                    <span className="sr-only">{counts[view] === 1 ? "game" : "games"}</span>
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function MyGamesResults({ result, view, invalidView = false }: { result: MyGamesResult; view: MyGamesView; invalidView?: boolean }) {
  if (!result.ok) {
    return (
      <>
        <MyGamesViews current={view} />
        {result.kind === "signed_out" ? (
          <Notice tone="warning" title="You're signed out">
            <p>{result.message}</p>
            <p className="mt-2">
              <SignInLink className="font-bold underline underline-offset-2">Sign in</SignInLink>
            </p>
          </Notice>
        ) : result.kind === "forbidden" ? (
          <Notice tone="error" title="My Games isn't available for this account">
            <p>{result.message}</p>
          </Notice>
        ) : (
          <Notice tone="error" title="Your games couldn't be loaded">
            <p>{result.message}</p>
            <p className="mt-2">
              <Link href={myGamesHref(view)} className="font-bold underline underline-offset-2">
                Try again
              </Link>
            </p>
          </Notice>
        )}
      </>
    );
  }

  const { page } = result;
  const countText =
    page.total === 0
      ? view === "hosting"
        ? "You're not hosting any upcoming games"
        : "No upcoming games"
      : view === "hosting"
        ? `Hosting ${page.total} upcoming ${page.total === 1 ? "game" : "games"}`
        : `${page.total} upcoming ${page.total === 1 ? "game" : "games"}`;

  return (
    <>
      <MyGamesViews current={view} counts={page.counts} />
      <section aria-labelledby="my-games-heading" className="grid gap-4">
        <div>
          <h2 id="my-games-heading" className="text-2xl font-bold tracking-tight">
            {HEADINGS[view]}
          </h2>
          <p className="mt-1 text-sm text-muted">Times are campus time. A game leaves this list when it starts.</p>
        </div>

        {invalidView ? (
          <Notice tone="info" title="Showing Upcoming">
            <p>That link asked for a view that doesn&apos;t exist, so all your upcoming games are shown.</p>
          </Notice>
        ) : null}
        {result.cursorReset ? (
          <Notice tone="info" title="Showing the first page">
            <p>That page link doesn&apos;t match this view any more, so the list starts from the beginning.</p>
          </Notice>
        ) : null}

        <p id="my-games-count" className="text-sm font-bold text-muted" aria-live="polite">
          {countText}
        </p>

        {page.items.length === 0 ? (
          !page.isFirstPage ? (
            <EmptyState icon="calendar" title="No more games on this page" action={<ButtonLink href={myGamesHref(view)} variant="secondary">Go to the first page</ButtonLink>}>
              <p>Games may have started, or you may have left them, since this page link was made.</p>
            </EmptyState>
          ) : view === "hosting" ? (
            <EmptyState icon="calendar" title="You haven't hosted an upcoming game" action={<ButtonLink href="/games/new"><Icon name="plus" /> Create a game</ButtonLink>}>
              <p>Create a game and invite the campus to play. It appears here as soon as it&apos;s published.</p>
            </EmptyState>
          ) : (
            <EmptyState icon="calendar" title="Your schedule is wide open" action={<ButtonLink href="/games">Discover games</ButtonLink>}>
              <p>Join or create a game and it appears here straight away.</p>
            </EmptyState>
          )
        ) : (
          <ul className="grid gap-[15px]" aria-labelledby="my-games-heading">
            {page.items.map((game) => (
              <li key={game.id} className="min-w-0">
                <MyGameRow game={game} />
              </li>
            ))}
          </ul>
        )}

        {page.prevCursor || page.nextCursor ? (
          <nav aria-label="My Games pages" className="flex flex-wrap justify-between gap-3">
            {page.prevCursor ? (
              <Link href={myGamesHref(view, page.prevCursor)} rel="prev" className={buttonClasses("secondary")}>
                <Icon name="back" /> Earlier games
              </Link>
            ) : (
              <span />
            )}
            {page.nextCursor ? (
              <Link href={myGamesHref(view, page.nextCursor)} rel="next" className={buttonClasses("secondary")}>
                Later games <Icon name="arrow" />
              </Link>
            ) : null}
          </nav>
        ) : null}
      </section>
    </>
  );
}
