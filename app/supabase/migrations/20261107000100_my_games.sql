-- Bronco Pickup — Stage 8: My Games (FR-11; phase 09).
-- Contracts: docs/data-and-api-contracts.md "GET /api/my-games" and the Stage 8 amendment; D03/A04
-- (the organizer is always a member and counts as a player); D05 lifecycle (future active games only,
-- removal hides everything); NFR-07 (My Games agrees with details, discovery and committed rows).
--
-- The schedule is derived on every call from games + participations. Nothing is stored twice, so a
-- join, leave, edit, start or removal shows up the moment it commits.

-- One page of the caller's own upcoming games. Returns
--   { items: [card...], has_more: bool, total: int, counts: { upcoming: int, hosting: int } }
--  - p_view 'upcoming': every future active game the caller organizes or has joined;
--    'hosting': only the ones they organize.
--  - The set is the UNION of the caller's membership rows and the games they organize, so each game
--    appears once even though the organizer also has a membership row (D03).
--  - Cards have the list_games shape (same fields, same open/full rule, same organizer projection)
--    plus is_organizer. Order and keyset paging are list_games's: (starts_at, id) ascending, 'next'
--    pages after the cursor, 'prev' pages end before it.
--  - total counts the requested view; counts gives both views. All come from one snapshot.
-- Only an eligible student can call it (UNAUTHENTICATED / FORBIDDEN otherwise). There is no user
-- parameter: the schedule is always auth.uid()'s, so nobody can read another student's.
create function public.list_my_games(
  p_view text default 'upcoming',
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
  v_uid uuid := app_private.require_eligible_student();
  v_errors jsonb := '{}'::jsonb;
  -- Same clock as list_games and derive_status, so My Games and discovery agree on what has started.
  v_now timestamptz := now();
  v_total integer;
  v_upcoming integer;
  v_hosting integer;
  v_rows jsonb;
  v_count integer;
begin
  if p_view is null or p_view not in ('upcoming', 'hosting') then
    v_errors := v_errors || jsonb_build_object('view', jsonb_build_array('Choose Upcoming or Hosting.'));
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
    perform app_private.raise_app_error('VALIDATION', 'Some My Games options are not valid.', v_errors);
  end if;

  with mine_ids as (
    -- UNION (not UNION ALL) removes the organizer's own membership duplicate.
    select pa.game_id as id from public.participations pa where pa.user_id = v_uid
    union
    select g.id from public.games g where g.organizer_id = v_uid
  ), mine as materialized (
    select g.id, g.starts_at, (g.organizer_id = v_uid) as is_organizer, c.n as participant_count
      from mine_ids m
      join public.games g on g.id = m.id
      cross join lateral (select count(*)::integer as n from public.participations pa where pa.game_id = g.id) c
     where g.status = 'active'
       and g.starts_at > v_now
  ), matches as (
    select * from mine where p_view = 'upcoming' or is_organizer
  ), page as (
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
         (select count(*)::integer from mine),
         (select count(*)::integer from mine where is_organizer),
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
                    'is_organizer', pg.is_organizer,
                    'organizer', (select jsonb_build_object('id', p.id, 'display_name', p.display_name, 'avatar_path', p.avatar_path)
                                    from public.profiles p where p.id = g.organizer_id))
                  order by g.starts_at, g.id)
             from page pg
             join public.games g on g.id = pg.id
            where pg.rn <= p_limit), '[]'::jsonb)
    into v_total, v_upcoming, v_hosting, v_count, v_rows;

  return jsonb_build_object(
    'items', v_rows,
    'has_more', v_count > p_limit,
    'total', v_total,
    'counts', jsonb_build_object('upcoming', v_upcoming, 'hosting', v_hosting));
end;
$$;

comment on function public.list_my_games(text, integer, timestamptz, uuid, text) is
  'FR-11 My Games: the caller''s future active hosted and joined games (deduplicated), list_games card shape + is_organizer, keyset pages on (starts_at, id).';

revoke all on function public.list_my_games(text, integer, timestamptz, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.list_my_games(text, integer, timestamptz, uuid, text) to authenticated;
