-- Bronco Pickup — Stage 6, migration 1: game discovery (FR-03 browse/search, FR-04 filters).
-- Contracts: docs/data-and-api-contracts.md "GET /api/games" and the Stage 6 amendment; D04 campus
-- day boundaries; D05 lifecycle (future active games only); A03 visitor projection; A07 labels;
-- A08 skill levels (the "All levels" matching rule is app_private.skill_filter_matches below).
--
-- Everything happens here, against committed rows and database time: search, the six filters, the
-- open-spot calculation, sorting and keyset pagination. Availability is filtered before the page is
-- cut, so "open spots only" never returns a short page while more matches exist.

-- A08 "All levels" rule shared by every discovery path (mirrored by src/domain/discovery-rules.ts):
--  - filter "beginner" / "intermediate" / "advanced" matches games at that level AND games open to
--    all levels (an all-levels game welcomes every player);
--  - filter "all_levels" matches only games marked All levels;
--  - no filter matches everything.
-- Deliberately without "set search_path": that clause stops PostgreSQL from inlining the function,
-- which made it a per-row call (about 30 ms on 1,850 rows in the Stage 6 baseline). The body uses only
-- built-in text comparison, resolved from pg_catalog, and its only caller (list_games) runs with an
-- empty search_path.
create function app_private.skill_filter_matches(p_filter text, p_game_skill text)
returns boolean
language sql
immutable
parallel safe
as $$
  select p_filter is null
      or p_game_skill = p_filter
      or (p_filter <> 'all_levels' and p_game_skill = 'all_levels')
$$;

-- Search normalization: lower case, whitespace runs (incl. tabs/newlines) collapsed to one space,
-- trimmed. Returns the distinct words; each word must appear in the title, sport label or location
-- label (substring match, so "bask" finds Basketball). Plain position() is used, so % _ \ in a query
-- are literal characters, never patterns.
create function app_private.search_terms(p_query text)
returns text[]
language sql
immutable
parallel safe
set search_path = ''
as $$
  select coalesce(array_agg(distinct t), '{}')
    from regexp_split_to_table(lower(app_private.trim_text(regexp_replace(coalesce(p_query, ''), '\s+', ' ', 'g'))), ' ') as t
   where t <> ''
$$;

-- One discovery page. Inputs are validated (VALIDATION with field errors); unknown vocabulary is
-- refused rather than ignored. Returns
--   { items: [card...], has_more: bool, total: int }
-- items are sorted by (starts_at, id). With p_direction = 'next' the page starts after the cursor
-- tuple; with 'prev' it ends before it (still returned in ascending order). has_more says whether
-- more matches exist beyond the page in that direction. total counts every match (no cursor).
-- Cards never contain organizer ids, request ids, moderation fields, emails or messages; visitors
-- (A03) get organizer = null, confirmed students get the organizer's display name and avatar path.
create function public.list_games(
  p_query text default null,
  p_sport text default null,
  p_date date default null,
  p_location text default null,
  p_skill text default null,
  p_atmosphere text default null,
  p_open_only boolean default false,
  p_limit integer default 20,
  p_cursor_starts_at timestamptz default null,
  p_cursor_id uuid default null,
  p_direction text default 'next')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_errors jsonb := '{}'::jsonb;
  v_terms text[];
  v_day_start timestamptz;
  v_day_end timestamptz;
  v_eligible boolean := app_private.is_eligible_student();
  v_now timestamptz := now();
  v_total integer;
  v_rows jsonb;
  v_count integer;
  v_has_more boolean;
begin
  if p_query is not null and char_length(app_private.trim_text(p_query)) > 100 then
    v_errors := v_errors || jsonb_build_object('q', jsonb_build_array('Use 100 characters or fewer.'));
  end if;
  if p_sport is not null and not exists (select 1 from public.sports where id = p_sport) then
    v_errors := v_errors || jsonb_build_object('sport', jsonb_build_array('Choose a sport from the list.'));
  end if;
  if p_location is not null and not exists (select 1 from public.locations where id = p_location) then
    v_errors := v_errors || jsonb_build_object('location', jsonb_build_array('Choose a location from the list.'));
  end if;
  if p_skill is not null and p_skill not in ('beginner', 'intermediate', 'advanced', 'all_levels') then
    v_errors := v_errors || jsonb_build_object('skill', jsonb_build_array('Choose a skill level.'));
  end if;
  if p_atmosphere is not null and p_atmosphere not in ('casual', 'competitive') then
    v_errors := v_errors || jsonb_build_object('atmosphere', jsonb_build_array('Choose an atmosphere.'));
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 50 then
    v_errors := v_errors || jsonb_build_object('limit', jsonb_build_array('Use a page size from 1 to 50.'));
  end if;
  if (p_cursor_starts_at is null) <> (p_cursor_id is null) then
    v_errors := v_errors || jsonb_build_object('cursor', jsonb_build_array('Incomplete cursor.'));
  end if;
  if p_direction is null or p_direction not in ('next', 'prev') then
    v_errors := v_errors || jsonb_build_object('cursor', jsonb_build_array('Unknown page direction.'));
  end if;
  if v_errors <> '{}'::jsonb then
    perform app_private.raise_app_error('VALIDATION', 'Some search filters are not valid.', v_errors);
  end if;

  v_terms := app_private.search_terms(p_query);
  if cardinality(v_terms) > 10 then
    perform app_private.raise_app_error('VALIDATION', 'Some search filters are not valid.',
      jsonb_build_object('q', jsonb_build_array('Use 10 words or fewer.')));
  end if;

  -- D04: a campus day runs from campus midnight to the next campus midnight, each converted to UTC
  -- separately (23 or 25 hours on daylight-saving change days, never an assumed 24).
  if p_date is not null then
    v_day_start := p_date::timestamp at time zone 'America/Los_Angeles';
    v_day_end := (p_date + 1)::timestamp at time zone 'America/Los_Angeles';
  end if;

  -- One statement, one snapshot: the match set (with live counts) is computed once and used both for
  -- the total and for the page, so they always agree.
  with matches as materialized (
    select g.id, g.starts_at, c.n as participant_count
      from public.games g
      join public.sports s on s.id = g.sport_id
      join public.locations l on l.id = g.location_id
      cross join lateral (select count(*)::integer as n from public.participations pa where pa.game_id = g.id) c
     where g.status = 'active'
       and g.starts_at > v_now
       and (p_sport is null or g.sport_id = p_sport)
       and (p_location is null or g.location_id = p_location)
       and (p_atmosphere is null or g.atmosphere = p_atmosphere)
       and app_private.skill_filter_matches(p_skill, g.skill_level)
       and (v_day_start is null or (g.starts_at >= v_day_start and g.starts_at < v_day_end))
       and (not coalesce(p_open_only, false) or c.n < g.max_players)
       and (cardinality(v_terms) = 0 or not exists (
             select 1 from unnest(v_terms) as t (term)
              where position(t.term in lower(g.title || ' ' || s.name || ' ' || l.name)) = 0))
  ), page as (
    -- Keyset page: the p_limit + 1 rows nearest the cursor in the requested direction.
    select m.*,
           row_number() over (order by
             case when p_direction = 'next' then m.starts_at end asc,
             case when p_direction = 'next' then m.id end asc,
             case when p_direction = 'prev' then m.starts_at end desc,
             case when p_direction = 'prev' then m.id end desc) as rn
      from matches m
     where p_cursor_id is null
        or (p_direction = 'next' and (m.starts_at, m.id) > (p_cursor_starts_at, p_cursor_id))
        or (p_direction = 'prev' and (m.starts_at, m.id) < (p_cursor_starts_at, p_cursor_id))
  )
  select (select count(*)::integer from matches),
         (select count(*)::integer from page where rn <= p_limit + 1),
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'id', g.id,
                    'title', g.title,
                    'sport', g.sport_id,
                    'starts_at', g.starts_at,
                    'location', g.location_id,
                    'skill_level', g.skill_level,
                    'atmosphere', g.atmosphere,
                    'max_players', g.max_players,
                    'participant_count', pg.participant_count,
                    'spots_left', greatest(g.max_players - pg.participant_count, 0),
                    'status', app_private.derive_status(g.starts_at, pg.participant_count, g.max_players),
                    'organizer', case when v_eligible then
                        (select jsonb_build_object('id', p.id, 'display_name', p.display_name, 'avatar_path', p.avatar_path)
                           from public.profiles p where p.id = g.organizer_id)
                      end)
                  order by g.starts_at, g.id)
             from page pg
             join public.games g on g.id = pg.id
            where pg.rn <= p_limit), '[]'::jsonb)
    into v_total, v_count, v_rows;

  v_has_more := v_count > p_limit;
  return jsonb_build_object('items', v_rows, 'has_more', v_has_more, 'total', v_total);
end;
$$;

comment on function public.list_games(text, text, date, text, text, text, boolean, integer, timestamptz, uuid, text) is
  'FR-03/FR-04 discovery: future active games, search + six filters, open-spot filter before paging, keyset pages on (starts_at, id). A03 projection.';

-- Supports the default (no-filter) listing and every keyset page: status, starts_at, id order.
-- (games_status_starts_idx from Stage 2 already has exactly this shape; sport/location partial
-- indexes cover the selective filters.) Participation counts use the primary key (game_id, user_id).

revoke all on function app_private.skill_filter_matches(text, text) from public, anon, authenticated;
revoke all on function app_private.search_terms(text) from public, anon, authenticated;
revoke all on function public.list_games(text, text, date, text, text, text, boolean, integer, timestamptz, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.list_games(text, text, date, text, text, text, boolean, integer, timestamptz, uuid, text)
  to anon, authenticated;
