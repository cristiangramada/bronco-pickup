import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { loadMyGames } from "@/application/my-games";
import { PageHeader } from "@/components/layout/page-header";
import { RefreshOnFocus } from "@/components/layout/refresh-on-focus";
import { RequireStudent } from "@/components/layout/require-auth";
import { ButtonLink } from "@/components/ui/button";
import { LoadingBlock } from "@/components/ui/feedback";
import { Icon } from "@/components/ui/icon";
import { createMyGamesRepository } from "@/data/my-games-repository";
import { createServerDataClient } from "@/data/supabase-server";
import { parseMyGamesParams } from "@/domain/my-games-rules";
import { MyGamesResults } from "@/features/my-games/my-games-results";

export const metadata: Metadata = { title: "My Games" };

/**
 * FR-11 My Games: the signed-in student's upcoming hosted and joined games, from list_my_games with
 * their own session on every request. Nothing here is cached across requests or users (the page
 * reads the session cookie and calls connection()), so switching accounts can't show someone
 * else's schedule. Join, leave, create and edit revalidate every page, and returning to the tab
 * re-renders from the server.
 */
export default function MyGamesPage({ searchParams }: PageProps<"/my-games">) {
  return (
    <Suspense fallback={<LoadingBlock label="Checking your account…" />}>
      <RequireStudent returnTo="/my-games">
        <PageHeader
          eyebrow="Your schedule"
          title="My Games"
          description="Everything you've joined or organized that hasn't started yet, in one place."
          actions={
            <ButtonLink href="/games/new">
              <Icon name="plus" /> Create a game
            </ButtonLink>
          }
        />
        <Suspense fallback={<LoadingBlock label="Loading your games…" rows={3} />}>
          <MyGames searchParams={searchParams} />
        </Suspense>
      </RequireStudent>
    </Suspense>
  );
}

async function MyGames({ searchParams }: Pick<PageProps<"/my-games">, "searchParams">) {
  const parsed = parseMyGamesParams(await searchParams);
  // Request time only, never a prerender: the schedule depends on the session and database time.
  await connection();
  const result = await loadMyGames(createMyGamesRepository(await createServerDataClient()), parsed.view, parsed.cursor);
  return (
    <>
      <RefreshOnFocus />
      <MyGamesResults result={result} view={parsed.view} invalidView={parsed.invalidView} />
    </>
  );
}
