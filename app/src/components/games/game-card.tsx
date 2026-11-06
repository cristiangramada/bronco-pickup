import type { GameSummary } from "@/application/dto";
import { STATUS_LABELS, spotsRemaining } from "@/domain/game-status";
import { atmosphereLabel, locationLabel, skillLevelLabel, sportLabel, type Sport } from "@/domain/vocabulary";
import { formatCampusDate, formatCampusTime } from "@/lib/campus-time";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/feedback";
import { Icon } from "@/components/ui/icon";

export const SPORT_VISUALS: Record<Sport, { gradient: string; glyph: string }> = {
  basketball: { gradient: "from-[#b9542f] to-[#e49c4e]", glyph: "🏀" },
  volleyball: { gradient: "from-[#38528d] to-[#778cbe]", glyph: "🏐" },
  indoor_soccer: { gradient: "from-[#1f5f63] to-[#5fa3a0]", glyph: "⚽" },
  soccer: { gradient: "from-[#277362] to-[#6cad91]", glyph: "⚽" },
  badminton: { gradient: "from-[#7a4f8c] to-[#b18cc2]", glyph: "🏸" },
  pickleball: { gradient: "from-[#5f8a2a] to-[#c3d85a]", glyph: "🏓" },
  racquetball: { gradient: "from-[#2f5f8f] to-[#6fa0c8]", glyph: "🎾" },
  squash: { gradient: "from-[#8a5a2b] to-[#d3a467]", glyph: "🎾" },
  rock_climbing: { gradient: "from-[#6b4f3a] to-[#b28c6a]", glyph: "🧗" },
  swimming: { gradient: "from-[#1f6f9a] to-[#64b5d9]", glyph: "🏊" },
  tennis: { gradient: "from-[#759d2d] to-[#b7d45c]", glyph: "🎾" },
  flag_football: { gradient: "from-[#7a3b2e] to-[#c9774f]", glyph: "🏈" },
  frisbee: { gradient: "from-[#3d6b4f] to-[#8cc29a]", glyph: "🥏" },
};

const statusTone = { open: "mint", full: "gold", past: "neutral", removed: "danger" } as const;

/**
 * Game card from the UI reference. Purely presentational: availability values must come from
 * committed database counts, never browser-owned state.
 */
export function GameCard({ game, href }: { game: GameSummary; href: string }) {
  const visual = SPORT_VISUALS[game.sport];
  const left = spotsRemaining(game.participantCount, game.maxPlayers);
  return (
    <article className="relative flex min-w-0 flex-col overflow-hidden rounded-[22px] border border-line bg-surface shadow-card transition motion-safe:hover:-translate-y-1 hover:shadow-lift">
      <div className={`relative flex min-h-36 items-end overflow-hidden bg-gradient-to-br p-4 ${visual.gradient}`}>
        <span className="absolute -top-14 -right-9 size-[150px] rounded-full border-[30px] border-white/20" aria-hidden />
        <span className="absolute right-5 bottom-2 -rotate-8 text-7xl" aria-hidden>
          {visual.glyph}
        </span>
        <Badge tone={statusTone[game.status]} className="relative">
          {STATUS_LABELS[game.status]}
        </Badge>
      </div>
      <div className="flex flex-1 flex-col p-[18px]">
        <div className="flex flex-wrap gap-1.5">
          <Badge>{sportLabel(game.sport)}</Badge>
          <Badge tone="gold">{skillLevelLabel(game.skillLevel)}</Badge>
          <Badge tone="rust">{atmosphereLabel(game.atmosphere)}</Badge>
        </div>
        <h3 className="mt-2.5 mb-2 text-lg font-bold tracking-tight">{game.title}</h3>
        <dl className="grid gap-2 text-sm text-muted">
          <div className="flex items-center gap-2">
            <dt>
              <Icon name="clock" size={18} />
              <span className="sr-only">When</span>
            </dt>
            <dd>
              <time dateTime={game.startsAt}>
                {formatCampusDate(game.startsAt)} · {formatCampusTime(game.startsAt)}
              </time>
            </dd>
          </div>
          <div className="flex items-center gap-2">
            <dt>
              <Icon name="pin" size={18} />
              <span className="sr-only">Where</span>
            </dt>
            <dd>{locationLabel(game.location)}</dd>
          </div>
          <div className="flex items-center gap-2">
            <dt>
              <Icon name="user" size={18} />
              <span className="sr-only">Organizer</span>
            </dt>
            <dd>{game.organizerName ? `Hosted by ${game.organizerName}` : "Sign in to see who's playing"}</dd>
          </div>
        </dl>
        <div className="mt-auto pt-4">
          <div className="mb-2 flex justify-between gap-2.5 text-xs font-bold">
            <span>
              {game.participantCount} of {game.maxPlayers} players
            </span>
            <span className={left === 0 ? "text-danger" : "text-brand"}>{left === 0 ? "No spots left" : `${left} spot${left === 1 ? "" : "s"} left`}</span>
          </div>
          <ProgressBar value={game.participantCount} max={game.maxPlayers} label={`${game.title}: ${game.participantCount} of ${game.maxPlayers} players`} />
          <ButtonLink href={href} variant="secondary" className="mt-4 w-full">
            View game <span className="sr-only">: {game.title}</span>
            <Icon name="arrow" />
          </ButtonLink>
        </div>
      </div>
    </article>
  );
}
