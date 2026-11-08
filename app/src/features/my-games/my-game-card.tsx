import type { MyGameCard } from "@/application/dto";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { locationLabel, sportLabel } from "@/domain/vocabulary";
import { campusDayParts, formatCampusDate, formatCampusTime } from "@/lib/campus-time";

/**
 * One My Games row from the UI reference (date tile, role badge, title, when/where/players, Open
 * game). Every value is the committed one from list_my_games at render time: the role comes from
 * games.organizer_id, the counts from the participation rows.
 */
export function MyGameRow({ game }: { game: MyGameCard }) {
  const { month, day } = campusDayParts(game.startsAt);
  const full = game.status === "full";
  return (
    <article className="grid grid-cols-[72px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 rounded-[22px] border border-line bg-surface p-[15px] shadow-card sm:grid-cols-[110px_minmax(0,1fr)_auto] sm:gap-x-5">
      <div className="grid h-full min-h-[84px] place-items-center content-center rounded-2xl bg-mint text-brand sm:min-h-[106px]" aria-hidden>
        <span className="text-xs font-extrabold tracking-[.1em]">{month}</span>
        <strong className="block text-[2rem] leading-none">{day}</strong>
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap gap-1.5">
          {game.isOrganizer ? <Badge tone="gold">Hosting</Badge> : <Badge>Joined</Badge>}
          <Badge tone="neutral">{sportLabel(game.sport)}</Badge>
          {full ? <Badge tone="rust">Full</Badge> : null}
        </div>
        <h3 className="mt-2 mb-1.5 text-lg font-bold tracking-tight break-words">{game.title}</h3>
        <p className="text-sm text-muted">
          <time dateTime={game.startsAt}>
            {formatCampusDate(game.startsAt)} · {formatCampusTime(game.startsAt)}
          </time>{" "}
          · {locationLabel(game.location)}
        </p>
        <p className="mt-1 text-sm text-muted">
          <span className="font-bold text-ink">
            {game.participantCount} of {game.maxPlayers} players
          </span>{" "}
          · {full ? "no spots left" : `${game.spotsLeft} spot${game.spotsLeft === 1 ? "" : "s"} left`} ·{" "}
          {game.isOrganizer ? "Hosted by you" : game.organizerName ? `Hosted by ${game.organizerName}` : "Organizer not shown"}
        </p>
      </div>
      <div className="col-span-2 flex justify-end sm:col-span-1">
        <ButtonLink href={`/games/${game.id}`} variant="secondary" size="sm">
          Open game <span className="sr-only">: {game.title}</span>
          <Icon name="arrow" />
        </ButtonLink>
      </div>
    </article>
  );
}
