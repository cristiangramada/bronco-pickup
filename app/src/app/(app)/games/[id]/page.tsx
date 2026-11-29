import type { Metadata } from "next";
import { Suspense } from "react";
import type { GameDetail } from "@/application/dto";
import { AppError } from "@/application/errors";
import { SPORT_VISUALS } from "@/components/games/game-card";
import { RefreshOnFocus } from "@/components/layout/refresh-on-focus";
import { SignInLink } from "@/components/layout/sign-in-link";
import { Avatar } from "@/components/ui/avatar";
import { Badge, Eyebrow } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { LoadingBlock, Notice, ProgressBar } from "@/components/ui/feedback";
import { Icon } from "@/components/ui/icon";
import { createGameRepository } from "@/data/game-repository";
import { createServerDataClient } from "@/data/supabase-server";
import { STATUS_LABELS } from "@/domain/game-status";
import { locationLabel, skillLevelLabel, sportLabel } from "@/domain/vocabulary";
import { BackToGames } from "@/features/discovery/last-search";
import { MEETING_POINT_NOTICE } from "@/features/games/copy";
import { ParticipationControl, type ParticipationState } from "@/features/participation/participation-control";
import { ReportDialog } from "@/features/moderation/report-dialog";
import { GameLoadError, GameNotFound } from "@/features/games/game-unavailable";
import { formatCampusDate, formatCampusTime } from "@/lib/campus-time";
import { getViewer } from "@/server/session";

export const metadata: Metadata = { title: "Game details" };

/**
 * FR-07 game details at the game's stable URL, read from get_game: committed values, live counts and
 * a status derived with database time. Visitors see counts only (A03); signed-in, confirmed students
 * also see the organizer and the player list (id, display name, avatar — never emails). get_game
 * carries no messages. Started games stay readable by direct link (D05); removed and missing games
 * share one "isn't available" view. Join/leave (FR-08) goes through ParticipationControl; which button
 * it shows comes from this committed read, never from the client.
 */
export default function GameDetailsPage({ params, searchParams }: PageProps<"/games/[id]">) {
  return (
    <>
      <BackToGames />
      <Suspense fallback={<LoadingBlock label="Loading the game…" rows={2} />}>
        <GameDetails params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const statusTone = { open: "mint", full: "gold", past: "neutral" } as const;
const STATUS_DETAIL = { open: "Open for players", full: "Full", past: "Started" } as const;
const PARTICIPATION_NOTE: Record<ParticipationState, string> = {
  started: "This game has started. It can no longer be edited, joined or left.",
  organizer: "You're hosting this game and count as one of the players. Organizers can't leave their own game.",
  member: "Leaving frees your spot for someone else. You can leave any time before the game starts.",
  open: "Joining adds you to the player list straight away, if a spot is still free when your request arrives.",
  full: "Joining and leaving stop when the game starts.",
  visitor: "Sign in with your CPP account to join this game.",
  profile_missing: "Joining needs a student profile.",
};

async function GameDetails({ params, searchParams }: Pick<PageProps<"/games/[id]">, "params" | "searchParams">) {
  const { id } = await params;
  const query = await searchParams;
  const viewer = await getViewer();

  let game: GameDetail;
  try {
    game = await createGameRepository(await createServerDataClient()).getGame(id);
  } catch (err) {
    if (err instanceof AppError && err.code === "NOT_FOUND") return <GameNotFound />;
    return <GameLoadError retryHref={`/games/${encodeURIComponent(id)}`} />;
  }

  const isOrganizer = game.viewer?.isOrganizer === true;
  const started = game.status === "past";
  // Confirmation after a committed create/edit (the form navigates here only after success).
  const confirmation = isOrganizer ? (query.published === "1" ? "published" : query.saved === "1" ? "saved" : null) : null;
  const visual = SPORT_VISUALS[game.sport];
  const viewerId = viewer.status === "visitor" ? null : viewer.userId;
  const participation: ParticipationState = started
    ? "started"
    : viewer.status === "profile_missing"
      ? "profile_missing"
      : viewer.status === "visitor" || !game.viewer
        ? "visitor"
        : isOrganizer
          ? "organizer"
          : game.viewer.isMember
            ? "member"
            : game.status === "full"
              ? "full"
              : "open";

  return (
    <>
      <RefreshOnFocus />
      {confirmation ? (
        <Notice tone="success" title={confirmation === "published" ? "Game published" : "Changes saved"} className="mb-5">
          <p>
            {confirmation === "published"
              ? "Your game is saved and you're on the player list as the organizer. Share this page's link with other students."
              : "Your changes are saved. Players see the new details right away."}
          </p>
        </Notice>
      ) : null}

      {/*
        Three blocks in reading order: key facts, then availability with Join/Leave, then the
        description and players. On phones and tablets they stack in that order, so joining is
        right below the game's date, place and level instead of after the whole player list. On
        desktop (lg) the facts and the description join into one card on the left (no row gap,
        shared border, each block's shadow clipped at the seam) and the availability column sits on
        the right, spanning both rows, as before.
      */}
      <div className="grid items-start gap-[22px] lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_1fr] lg:gap-y-0">
        <div className="min-w-0 overflow-hidden rounded-[22px] border border-line bg-surface shadow-card lg:col-start-1 lg:row-start-1 lg:rounded-b-none lg:border-b-0 lg:[clip-path:inset(-40px_-40px_0_-40px)]">
          <div className={`relative flex min-h-44 items-end overflow-hidden bg-gradient-to-br p-[clamp(18px,4vw,30px)] text-white ${visual.gradient}`}>
            <span className="absolute -top-14 -right-9 size-[170px] rounded-full border-[30px] border-white/20" aria-hidden />
            <span className="absolute right-6 bottom-3 -rotate-8 text-7xl" aria-hidden>
              {visual.glyph}
            </span>
            <div className="relative min-w-0 pr-16">
              <div className="flex flex-wrap gap-1.5">
                <Badge tone={statusTone[game.status]}>{STATUS_LABELS[game.status]}</Badge>
                <Badge tone="gold">
                  {skillLevelLabel(game.skillLevel)}
                </Badge>
              </div>
              <h1 className="mt-3 text-[clamp(1.8rem,4vw,2.8rem)] leading-tight font-extrabold tracking-[-0.04em] break-words [text-shadow:0_2px_12px_rgba(0,0,0,.25)]">
                {game.title}
              </h1>
            </div>
          </div>

          <div className="p-[clamp(18px,4vw,30px)] lg:pb-0">
            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              <Stat label="Date & time">
                <time dateTime={game.startsAt}>
                  {formatCampusDate(game.startsAt)} · {formatCampusTime(game.startsAt)}
                </time>
              </Stat>
              <Stat label="Sport">{sportLabel(game.sport)}</Stat>
              <Stat label="Campus location">{locationLabel(game.location)}</Stat>
              <Stat label="Skill level">{skillLevelLabel(game.skillLevel)}</Stat>
              <Stat label="Status">{STATUS_DETAIL[game.status]}</Stat>
            </dl>
            <p className="mt-3 text-xs text-muted">{MEETING_POINT_NOTICE}</p>
            {game.isUpdated ? (
              <p className="mt-3 text-sm font-semibold text-muted">
                <Icon name="edit" size={16} className="mr-1 inline align-[-3px]" />
                Updated{" "}
                <time dateTime={game.updatedAt}>
                  {formatCampusDate(game.updatedAt)} · {formatCampusTime(game.updatedAt)}
                </time>
              </p>
            ) : null}
          </div>
        </div>

        <aside className="grid gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <section aria-labelledby="availability-heading" className="rounded-[22px] border border-line bg-surface p-5 shadow-card">
            <Eyebrow>
              <span id="availability-heading">Availability</span>
            </Eyebrow>
            <div className="mt-3 mb-2 flex justify-between gap-2 text-sm font-bold">
              <span className={game.spotsLeft === 0 ? "text-danger" : "text-brand"}>
                {game.spotsLeft === 0 ? "No spots left" : `${game.spotsLeft} spot${game.spotsLeft === 1 ? "" : "s"} left`}
              </span>
              <span>
                {game.participantCount} / {game.maxPlayers} players
              </span>
            </div>
            <ProgressBar value={game.participantCount} max={game.maxPlayers} label={`${game.participantCount} of ${game.maxPlayers} players`} />
            <p className="mt-2 text-xs text-muted">Capacity {game.maxPlayers}, organizer included. Counts are live and can change at any moment.</p>
            <ParticipationControl key={game.id} gameId={game.id} gameTitle={game.title} state={participation} />
            {isOrganizer && !started ? (
              <ButtonLink href={`/games/${game.id}/edit`} variant="secondary" className="mt-4 w-full">
                <Icon name="edit" /> Edit game
              </ButtonLink>
            ) : null}
            {game.viewer?.isMember || game.viewer?.isOrganizer ? (
              <ButtonLink href={`/games/${game.id}/room`} variant="secondary" className="mt-3 w-full">
                <Icon name="message" /> Open game room
              </ButtonLink>
            ) : null}
            {viewer.status === "student" && game.status !== "past" ? <div className="mt-2 flex justify-end"><ReportDialog targetType="game" targetId={game.id} targetLabel="this game" /></div> : null}
            <p className="mt-4 text-xs leading-relaxed text-muted">{PARTICIPATION_NOTE[participation]}</p>
          </section>

          <section aria-labelledby="organizer-heading" className="rounded-[22px] border border-line bg-surface p-5 shadow-card">
            <Eyebrow>
              <span id="organizer-heading">Organizer</span>
            </Eyebrow>
            {game.organizer ? (
              <div className="mt-3 flex min-w-0 items-center gap-3">
                <Avatar name={game.organizer.displayName} path={game.organizer.avatarPath} size={44} decorative />
                <div className="min-w-0">
                  <strong className="block break-words">{game.organizer.displayName}</strong>
                  <small className="text-muted">Game organizer</small>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted">Sign in to see who&apos;s hosting.</p>
            )}
          </section>
        </aside>

        <div className="min-w-0 rounded-[22px] border border-line bg-surface p-[clamp(18px,4vw,30px)] shadow-card lg:col-start-1 lg:row-start-2 lg:rounded-t-none lg:border-t-0 lg:pt-0 lg:[clip-path:inset(0_-40px_-40px_-40px)]">
          <h2 className="mb-2 text-xl font-bold lg:mt-7">About this game</h2>
          <p className="leading-relaxed break-words whitespace-pre-line">{game.description}</p>

          <h2 className="mt-7 mb-3 text-xl font-bold">
            Players{" "}
            <span className="text-base font-semibold text-muted">
              {game.participantCount} of {game.maxPlayers}
            </span>
          </h2>
          {game.participants ? (
            <ul className="grid gap-2 sm:grid-cols-2" aria-label="Players">
              {game.participants.map((p) => (
                <li key={p.id} className="flex min-w-0 items-center gap-3 rounded-[14px] bg-[#f5f8f6] p-2.5">
                  <Avatar name={p.displayName} path={p.avatarPath} size={36} decorative />
                  <span className="min-w-0 font-bold break-words">
                    {p.displayName}
                    {p.isOrganizer ? <span className="font-semibold text-muted"> · Organizer</span> : null}
                    {p.id === viewerId ? <span className="font-semibold text-muted"> (you)</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">
              <SignInLink className="font-bold text-brand underline underline-offset-2">Sign in</SignInLink> to see who&apos;s playing.
            </p>
          )}
        </div>
      </div>
    </>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-[14px] bg-[#f5f8f6] p-3.5">
      <dt className="text-xs font-bold text-muted">{label}</dt>
      <dd className="mt-1 font-extrabold break-words">{children}</dd>
    </div>
  );
}
