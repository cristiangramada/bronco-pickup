-- Bronco Pickup — Stage 2, migration 5: transactional game primitives.
-- Contracts: create_game, update_game, join_game, leave_game (docs/data-and-api-contracts.md
-- "Transaction contracts"), plus get_game (A03-safe details) and health_check.
--
-- Locking protocol: every operation that reads or changes membership/capacity takes
-- `select ... from public.games where id = $1 for update` first, so create-membership, join, leave
-- and capacity edits on one game are serialized. Identity always comes from auth.uid().
-- Errors: P0001 with message = contract code (VALIDATION, UNAUTHENTICATED, FORBIDDEN, NOT_FOUND,
-- FULL, STARTED, VERSION_CONFLICT, IDEMPOTENCY_CONFLICT), detail = user text, hint = field errors.

-- D04: convert a campus-local wall time to UTC. Rejects nonexistent DST times; ambiguous times
-- need an explicit offset; a supplied offset must be valid for that local time.
create function app_private.campus_local_to_utc(
  p_local timestamp,
  p_offset text,
  out starts_at timestamptz,
  out error_field text,
  out error_message text)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_offsets text[] := array['-07:00', '-08:00'];
  v_valid text[] := '{}';
  v_candidate timestamptz;
  v_off text;
begin
  foreach v_off in array v_offsets loop
    v_candidate := (p_local - v_off::interval) at time zone 'UTC';
    if (v_candidate at time zone 'America/Los_Angeles') = p_local then
      v_valid := v_valid || v_off;
    end if;
  end loop;

  if cardinality(v_valid) = 0 then
    error_field := 'local_time';
    error_message := 'That time does not exist on this date in campus time (daylight saving change). Choose another time.';
    return;
  end if;

  if p_offset is not null then
    if not (p_offset = any (v_valid)) then
      error_field := 'utc_offset';
      error_message := 'That UTC offset does not match campus time on this date.';
      return;
    end if;
    v_off := p_offset;
  elsif cardinality(v_valid) > 1 then
    error_field := 'utc_offset';
    error_message := 'This time happens twice on this date (daylight saving change). Choose PDT (-07:00) or PST (-08:00).';
    return;
  else
    v_off := v_valid[1];
  end if;

  starts_at := (p_local - v_off::interval) at time zone 'UTC';
end;
$$;

-- Validate and normalize full game input (create and edit). Raises VALIDATION with field errors.
-- Does not check "in the future" (callers do, so idempotent create retries can be recognized).
create function app_private.parse_game_input(
  p_input jsonb,
  out title text,
  out sport_id text,
  out description text,
  out starts_at timestamptz,
  out location_id text,
  out skill_level text,
  out atmosphere text,
  out max_players smallint,
  out normalized jsonb)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_allowed text[] := array['title', 'sport', 'description', 'local_date', 'local_time', 'timezone',
                            'utc_offset', 'location', 'skill_level', 'atmosphere', 'max_players'];
  v_errors jsonb := '{}'::jsonb;
  v_key text;
  v_date date;
  v_time time;
  v_offset text;
  v_conv record;
  v_num numeric;
begin
  if p_input is null or jsonb_typeof(p_input) <> 'object' then
    perform app_private.raise_app_error('VALIDATION', 'Game details are missing.',
      jsonb_build_object('_form', jsonb_build_array('Expected an object of game fields.')));
  end if;

  for v_key in select jsonb_object_keys(p_input) loop
    if not (v_key = any (v_allowed)) then
      v_errors := v_errors || jsonb_build_object(v_key, jsonb_build_array('Unknown field.'));
    end if;
  end loop;

  -- title
  if jsonb_typeof(p_input -> 'title') is distinct from 'string' then
    v_errors := v_errors || jsonb_build_object('title', jsonb_build_array('Enter a title.'));
  else
    title := app_private.trim_text(p_input ->> 'title');
    if char_length(title) = 0 then
      v_errors := v_errors || jsonb_build_object('title', jsonb_build_array('Enter a title.'));
    elsif char_length(title) > 120 then
      v_errors := v_errors || jsonb_build_object('title', jsonb_build_array('Use 120 characters or fewer.'));
    end if;
  end if;

  -- description (FR-05 requires it)
  if jsonb_typeof(p_input -> 'description') is distinct from 'string' then
    v_errors := v_errors || jsonb_build_object('description', jsonb_build_array('Enter a description.'));
  else
    description := app_private.trim_text(p_input ->> 'description');
    if char_length(description) = 0 then
      v_errors := v_errors || jsonb_build_object('description', jsonb_build_array('Enter a description.'));
    elsif char_length(description) > 2000 then
      v_errors := v_errors || jsonb_build_object('description', jsonb_build_array('Use 2000 characters or fewer.'));
    end if;
  end if;

  -- sport and location (reference tables) and the A07 mapping
  if jsonb_typeof(p_input -> 'sport') is distinct from 'string'
     or not exists (select 1 from public.sports s where s.id = p_input ->> 'sport') then
    v_errors := v_errors || jsonb_build_object('sport', jsonb_build_array('Choose a sport from the list.'));
  else
    sport_id := p_input ->> 'sport';
  end if;
  if jsonb_typeof(p_input -> 'location') is distinct from 'string'
     or not exists (select 1 from public.locations l where l.id = p_input ->> 'location') then
    v_errors := v_errors || jsonb_build_object('location', jsonb_build_array('Choose a location from the list.'));
  else
    location_id := p_input ->> 'location';
  end if;
  if sport_id is not null and location_id is not null
     and not exists (select 1 from public.location_sports ls where ls.location_id = parse_game_input.location_id
                                                               and ls.sport_id = parse_game_input.sport_id) then
    v_errors := v_errors || jsonb_build_object('sport', jsonb_build_array('That sport is not offered at this location.'));
  end if;

  -- skill level (A08) and atmosphere (D06)
  if jsonb_typeof(p_input -> 'skill_level') is distinct from 'string'
     or (p_input ->> 'skill_level') not in ('beginner', 'intermediate', 'advanced', 'all_levels') then
    v_errors := v_errors || jsonb_build_object('skill_level', jsonb_build_array('Choose a skill level.'));
  else
    skill_level := p_input ->> 'skill_level';
  end if;
  if jsonb_typeof(p_input -> 'atmosphere') is distinct from 'string'
     or (p_input ->> 'atmosphere') not in ('casual', 'competitive') then
    v_errors := v_errors || jsonb_build_object('atmosphere', jsonb_build_array('Choose an atmosphere.'));
  else
    atmosphere := p_input ->> 'atmosphere';
  end if;

  -- capacity (D03/A04): integer 2–30
  if jsonb_typeof(p_input -> 'max_players') is distinct from 'number' then
    v_errors := v_errors || jsonb_build_object('max_players', jsonb_build_array('Enter a whole number from 2 to 30.'));
  else
    v_num := (p_input ->> 'max_players')::numeric;
    if v_num <> trunc(v_num) or v_num < 2 or v_num > 30 then
      v_errors := v_errors || jsonb_build_object('max_players', jsonb_build_array('Enter a whole number from 2 to 30.'));
    else
      max_players := v_num::smallint;
    end if;
  end if;

  -- campus date/time (D04)
  if (p_input ->> 'timezone') is distinct from 'America/Los_Angeles' then
    v_errors := v_errors || jsonb_build_object('timezone', jsonb_build_array('Times must be given in campus time (America/Los_Angeles).'));
  end if;
  if jsonb_typeof(p_input -> 'local_date') is distinct from 'string'
     or (p_input ->> 'local_date') !~ '^\d{4}-\d{2}-\d{2}$' then
    v_errors := v_errors || jsonb_build_object('local_date', jsonb_build_array('Enter a date as YYYY-MM-DD.'));
  else
    begin
      v_date := (p_input ->> 'local_date')::date;
      if to_char(v_date, 'YYYY-MM-DD') <> (p_input ->> 'local_date') then
        raise exception 'normalized date differs';
      end if;
    exception when others then
      v_date := null;
      v_errors := v_errors || jsonb_build_object('local_date', jsonb_build_array('Enter a real calendar date.'));
    end;
  end if;
  if jsonb_typeof(p_input -> 'local_time') is distinct from 'string'
     or (p_input ->> 'local_time') !~ '^([01]\d|2[0-3]):[0-5]\d$' then
    v_errors := v_errors || jsonb_build_object('local_time', jsonb_build_array('Enter a time as HH:MM (24-hour).'));
  else
    v_time := (p_input ->> 'local_time')::time;
  end if;
  if p_input ? 'utc_offset' and jsonb_typeof(p_input -> 'utc_offset') <> 'null' then
    if jsonb_typeof(p_input -> 'utc_offset') <> 'string' or (p_input ->> 'utc_offset') not in ('-07:00', '-08:00') then
      v_errors := v_errors || jsonb_build_object('utc_offset', jsonb_build_array('Offset must be -07:00 (PDT) or -08:00 (PST).'));
    else
      v_offset := p_input ->> 'utc_offset';
    end if;
  end if;
  if v_date is not null and v_time is not null and not (v_errors ? 'utc_offset') then
    select * into v_conv from app_private.campus_local_to_utc(v_date + v_time, v_offset);
    if v_conv.error_field is not null then
      v_errors := v_errors || jsonb_build_object(v_conv.error_field, jsonb_build_array(v_conv.error_message));
    else
      starts_at := v_conv.starts_at;
    end if;
  end if;

  if v_errors <> '{}'::jsonb then
    perform app_private.raise_app_error('VALIDATION', 'Some game details need attention.', v_errors);
  end if;

  normalized := jsonb_build_object(
    'title', title, 'sport', sport_id, 'description', description, 'starts_at', starts_at,
    'location', location_id, 'skill_level', skill_level, 'atmosphere', atmosphere, 'max_players', max_players);
end;
$$;

-- Lock the game row for a membership/capacity operation. Missing and removed share NOT_FOUND.
create function app_private.lock_active_game(p_game_id uuid)
returns public.games
language plpgsql
set search_path = ''
as $$
declare
  v_game public.games;
begin
  select * into v_game from public.games where id = p_game_id for update;
  if not found or v_game.status <> 'active' then
    perform app_private.raise_app_error('NOT_FOUND', 'This game is not available.');
  end if;
  return v_game;
end;
$$;

-- Derived lifecycle (D05): past > full > open (removed games never reach here).
create function app_private.derive_status(p_starts_at timestamptz, p_count integer, p_max integer)
returns text
language sql
stable
set search_path = ''
as $$
  select case when p_starts_at <= now() then 'past'
              when p_count >= p_max then 'full'
              else 'open' end
$$;

-- Game detail DTO. Visitors (A03) get counts only; confirmed students also get organizer and roster.
create function app_private.game_detail(p_game_id uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_game public.games;
  v_uid uuid := auth.uid();
  v_eligible boolean := app_private.is_eligible_student();
  v_count integer;
  v_result jsonb;
begin
  select * into v_game from public.games where id = p_game_id and status = 'active';
  if not found then
    return null;
  end if;
  select count(*) into v_count from public.participations where game_id = p_game_id;

  v_result := jsonb_build_object(
    'id', v_game.id,
    'title', v_game.title,
    'sport', v_game.sport_id,
    'description', v_game.description,
    'starts_at', v_game.starts_at,
    'location', v_game.location_id,
    'skill_level', v_game.skill_level,
    'atmosphere', v_game.atmosphere,
    'max_players', v_game.max_players,
    'participant_count', v_count,
    'spots_left', greatest(v_game.max_players - v_count, 0),
    'status', app_private.derive_status(v_game.starts_at, v_count, v_game.max_players),
    'created_at', v_game.created_at,
    'updated_at', v_game.updated_at,
    'is_updated', v_game.updated_at > v_game.created_at,
    'viewer', null,
    'organizer', null,
    'participants', null);

  if v_eligible then
    v_result := v_result || jsonb_build_object(
      'viewer', jsonb_build_object(
        'is_organizer', v_game.organizer_id = v_uid,
        'is_member', exists (select 1 from public.participations where game_id = p_game_id and user_id = v_uid)),
      'organizer', (select jsonb_build_object('id', p.id, 'display_name', p.display_name, 'avatar_path', p.avatar_path)
                      from public.profiles p where p.id = v_game.organizer_id),
      'participants', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', p.id, 'display_name', p.display_name, 'avatar_path', p.avatar_path,
                 'is_organizer', p.id = v_game.organizer_id)
               order by (p.id = v_game.organizer_id) desc, pa.joined_at, p.id)
          from public.participations pa join public.profiles p on p.id = pa.user_id
         where pa.game_id = p_game_id), '[]'::jsonb));
  end if;
  return v_result;
end;
$$;

-- Participation result DTO (committed counts after the operation, still under the game lock).
create function app_private.participation_result(p_game public.games, p_uid uuid, p_changed boolean)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_count integer;
begin
  select count(*) into v_count from public.participations where game_id = p_game.id;
  return jsonb_build_object(
    'game_id', p_game.id,
    'is_member', exists (select 1 from public.participations where game_id = p_game.id and user_id = p_uid),
    'changed', p_changed,
    'participant_count', v_count,
    'max_players', p_game.max_players,
    'spots_left', greatest(p_game.max_players - v_count, 0),
    'status', app_private.derive_status(p_game.starts_at, v_count, p_game.max_players));
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Public RPCs
-- ---------------------------------------------------------------------------------------------

create function public.get_game(p_game_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_detail jsonb;
begin
  v_detail := app_private.game_detail(p_game_id);
  if v_detail is null then
    perform app_private.raise_app_error('NOT_FOUND', 'This game is not available.');
  end if;
  return v_detail;
end;
$$;

create function public.create_game(p_input jsonb, p_request_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := app_private.require_eligible_student();
  v_in record;
  v_hash text;
  v_id uuid;
  v_existing record;
begin
  if p_request_id is null then
    perform app_private.raise_app_error('VALIDATION', 'A request id is required.',
      jsonb_build_object('request_id', jsonb_build_array('Required.')));
  end if;

  select * into v_in from app_private.parse_game_input(p_input);
  v_hash := md5(v_in.normalized::text);

  -- Idempotent retry: same organizer + request id returns the original game.
  select id, create_request_hash into v_existing
    from public.games where organizer_id = v_uid and create_request_id = p_request_id;
  if not found then
    if v_in.starts_at <= now() then
      perform app_private.raise_app_error('VALIDATION', 'Some game details need attention.',
        jsonb_build_object('local_time', jsonb_build_array('Choose a time in the future.')));
    end if;

    insert into public.games (organizer_id, title, sport_id, description, starts_at, location_id, skill_level,
                              atmosphere, max_players, create_request_id, create_request_hash)
    values (v_uid, v_in.title, v_in.sport_id, v_in.description, v_in.starts_at, v_in.location_id, v_in.skill_level,
            v_in.atmosphere, v_in.max_players, p_request_id, v_hash)
    on conflict (organizer_id, create_request_id) do nothing
    returning id into v_id;

    if v_id is not null then
      -- Organizer membership in the same transaction (trigger takes the game lock).
      insert into public.participations (game_id, user_id) values (v_id, v_uid);
      return app_private.game_detail(v_id);
    end if;

    -- A concurrent retry with the same request id committed first.
    select id, create_request_hash into v_existing
      from public.games where organizer_id = v_uid and create_request_id = p_request_id;
  end if;

  if v_existing.create_request_hash <> v_hash then
    perform app_private.raise_app_error('IDEMPOTENCY_CONFLICT',
      'This request was already used with different details. Reload and try again.');
  end if;
  v_id := v_existing.id;
  if app_private.game_detail(v_id) is null then
    perform app_private.raise_app_error('NOT_FOUND', 'This game is not available.');
  end if;
  return app_private.game_detail(v_id);
end;
$$;

create function public.update_game(p_game_id uuid, p_input jsonb, p_expected_updated_at timestamptz)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := app_private.require_eligible_student();
  v_game public.games;
  v_in record;
  v_count integer;
begin
  v_game := app_private.lock_active_game(p_game_id);
  if v_game.organizer_id <> v_uid then
    perform app_private.raise_app_error('FORBIDDEN', 'Only the organizer can edit this game.');
  end if;
  if v_game.starts_at <= now() then
    perform app_private.raise_app_error('STARTED', 'This game has already started and can no longer be edited.');
  end if;
  if p_expected_updated_at is null or v_game.updated_at <> p_expected_updated_at then
    perform app_private.raise_app_error('VERSION_CONFLICT',
      'This game was changed since you opened it. Reload to see the latest details.');
  end if;

  select * into v_in from app_private.parse_game_input(p_input);
  if v_in.starts_at <= now() then
    perform app_private.raise_app_error('VALIDATION', 'Some game details need attention.',
      jsonb_build_object('local_time', jsonb_build_array('Choose a time in the future.')));
  end if;
  select count(*) into v_count from public.participations where game_id = p_game_id;
  if v_in.max_players < v_count then
    perform app_private.raise_app_error('VALIDATION', 'Some game details need attention.',
      jsonb_build_object('max_players', jsonb_build_array(format('Must be at least %s (current players).', v_count))));
  end if;

  update public.games
     set title = v_in.title, sport_id = v_in.sport_id, description = v_in.description, starts_at = v_in.starts_at,
         location_id = v_in.location_id, skill_level = v_in.skill_level, atmosphere = v_in.atmosphere,
         max_players = v_in.max_players
   where id = p_game_id;
  return app_private.game_detail(p_game_id);
end;
$$;

create function public.join_game(p_game_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := app_private.require_eligible_student();
  v_game public.games;
  v_count integer;
begin
  v_game := app_private.lock_active_game(p_game_id);
  if v_game.starts_at <= now() then
    perform app_private.raise_app_error('STARTED', 'This game has already started.');
  end if;
  if exists (select 1 from public.participations where game_id = p_game_id and user_id = v_uid) then
    return app_private.participation_result(v_game, v_uid, false);
  end if;
  select count(*) into v_count from public.participations where game_id = p_game_id;
  if v_count >= v_game.max_players then
    perform app_private.raise_app_error('FULL', 'This game is full.');
  end if;
  insert into public.participations (game_id, user_id) values (p_game_id, v_uid);
  return app_private.participation_result(v_game, v_uid, true);
end;
$$;

create function public.leave_game(p_game_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := app_private.require_eligible_student();
  v_game public.games;
  v_changed boolean;
begin
  v_game := app_private.lock_active_game(p_game_id);
  if v_game.starts_at <= now() then
    perform app_private.raise_app_error('STARTED', 'This game has already started.');
  end if;
  if v_game.organizer_id = v_uid then
    perform app_private.raise_app_error('FORBIDDEN', 'The organizer cannot leave their own game.');
  end if;
  delete from public.participations where game_id = p_game_id and user_id = v_uid;
  v_changed := found;
  return app_private.participation_result(v_game, v_uid, v_changed);
end;
$$;

-- Readiness probe for /api/health/ready. Reveals nothing beyond "the database answered".
create function public.health_check()
returns boolean
language sql
stable
set search_path = ''
as $$ select true $$;

-- EXECUTE grants: internal helpers stay private; writes are authenticated-only.
revoke all on function app_private.campus_local_to_utc(timestamp, text) from public, anon, authenticated;
revoke all on function app_private.parse_game_input(jsonb) from public, anon, authenticated;
revoke all on function app_private.lock_active_game(uuid) from public, anon, authenticated;
revoke all on function app_private.derive_status(timestamptz, integer, integer) from public, anon, authenticated;
revoke all on function app_private.game_detail(uuid) from public, anon, authenticated;
revoke all on function app_private.participation_result(public.games, uuid, boolean) from public, anon, authenticated;

revoke all on function public.get_game(uuid) from public, anon, authenticated, service_role;
revoke all on function public.create_game(jsonb, uuid) from public, anon, authenticated, service_role;
revoke all on function public.update_game(uuid, jsonb, timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.join_game(uuid) from public, anon, authenticated, service_role;
revoke all on function public.leave_game(uuid) from public, anon, authenticated, service_role;
revoke all on function public.health_check() from public, anon, authenticated, service_role;

grant execute on function public.get_game(uuid) to anon, authenticated;
grant execute on function public.create_game(jsonb, uuid) to authenticated;
grant execute on function public.update_game(uuid, jsonb, timestamptz) to authenticated;
grant execute on function public.join_game(uuid) to authenticated;
grant execute on function public.leave_game(uuid) to authenticated;
grant execute on function public.health_check() to anon, authenticated;
