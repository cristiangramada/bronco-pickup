-- Bronco Pickup — Stage 2, migration 2: core tables, constraints, indexes and integrity triggers.
-- Contracts: docs/data-and-api-contracts.md "Entities and relationships"; limits D06/A08; capacity D03/A04;
-- lifecycle D05; "Updated" note A06. Triggers here are defense in depth: they hold even for writers
-- that bypass the RPCs (service role, SQL console).

-- Raise a stable application error. message = contract error code, detail = user-facing text,
-- hint = JSON field errors (VALIDATION only). Adapters translate these; nothing else is exposed.
create function app_private.raise_app_error(p_code text, p_message text, p_field_errors jsonb default null)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using
    errcode = 'P0001',
    message = p_code,
    detail = p_message,
    hint = coalesce(p_field_errors::text, '');
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
    constraint profiles_display_name_length check (char_length(display_name) between 1 and 80 and display_name = app_private.trim_text(display_name)),
  avatar_path text
    constraint profiles_avatar_path_owned check (
      avatar_path is null
      or (avatar_path like id::text || '/%' and char_length(avatar_path) <= 200 and avatar_path !~ '(\.\.|//|\\)')
    ),
  bio text not null default ''
    constraint profiles_bio_length check (char_length(bio) <= 500 and bio = app_private.trim_text(bio)),
  preferred_sports text[] not null default '{}'
    constraint profiles_preferred_sports_shape check (cardinality(preferred_sports) <= 13 and array_position(preferred_sports, null) is null),
  skill_levels jsonb not null default '{}'::jsonb
    constraint profiles_skill_levels_object check (jsonb_typeof(skill_levels) = 'object'),
  role text not null default 'student'
    constraint profiles_role_valid check (role in ('student', 'administrator')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.profiles is 'One per auth user (bootstrap trigger). Role is changed only by app_private.set_administrator.';
comment on column public.profiles.skill_levels is 'Map of preferred sport id → beginner|intermediate|advanced (A08). Keys must be in preferred_sports.';

create function app_private.profiles_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_sport text;
  v_key text;
  v_value jsonb;
begin
  new.display_name := app_private.trim_text(new.display_name);
  new.bio := app_private.trim_text(coalesce(new.bio, ''));
  new.preferred_sports := coalesce(new.preferred_sports, '{}');
  new.skill_levels := coalesce(new.skill_levels, '{}'::jsonb);

  -- Deduplicate preferred sports, keep first-seen order.
  new.preferred_sports := array(
    select s from unnest(new.preferred_sports) with ordinality as t (s, n)
    group by s order by min(n)
  );
  foreach v_sport in array new.preferred_sports loop
    if not exists (select 1 from public.sports where id = v_sport) then
      raise exception using errcode = '23514', message = 'profiles_preferred_sports_known',
        detail = 'Unknown sport in preferred_sports.';
    end if;
  end loop;

  if jsonb_typeof(new.skill_levels) = 'object' then
    for v_key, v_value in select key, value from jsonb_each(new.skill_levels) loop
      if not (v_key = any (new.preferred_sports)) then
        raise exception using errcode = '23514', message = 'profiles_skill_levels_keys',
          detail = 'skill_levels may only contain preferred sports.';
      end if;
      if jsonb_typeof(v_value) <> 'string' or (v_value #>> '{}') not in ('beginner', 'intermediate', 'advanced') then
        raise exception using errcode = '23514', message = 'profiles_skill_levels_values',
          detail = 'Skill must be beginner, intermediate or advanced.';
      end if;
    end loop;
  end if;

  if tg_op = 'INSERT' then
    -- New profiles are always students; never trust signup metadata or client input for role.
    new.role := 'student';
    new.created_at := now();
    new.updated_at := now();
  else
    if new.id is distinct from old.id or new.created_at is distinct from old.created_at then
      raise exception using errcode = '42501', message = 'profiles_immutable_columns',
        detail = 'Profile id and creation time cannot change.';
    end if;
    -- Role changes only through the trusted provisioning function run by the database owner.
    if new.role is distinct from old.role
       and not (current_user in ('postgres', 'supabase_admin')
                and coalesce(current_setting('app.allow_role_change', true), '') = 'on') then
      raise exception using errcode = '42501', message = 'profiles_role_protected',
        detail = 'Role cannot be changed here.';
    end if;
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create trigger profiles_before_write
  before insert or update on public.profiles
  for each row execute function app_private.profiles_before_write();

-- ---------------------------------------------------------------------------------------------
-- games
-- ---------------------------------------------------------------------------------------------
create table public.games (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.profiles (id) on delete restrict,
  title text not null
    constraint games_title_length check (char_length(title) between 1 and 120 and title = app_private.trim_text(title)),
  sport_id text not null references public.sports (id) on delete restrict,
  description text not null
    constraint games_description_length check (char_length(description) between 1 and 2000 and description = app_private.trim_text(description)),
  starts_at timestamptz not null,
  location_id text not null references public.locations (id) on delete restrict,
  skill_level text not null
    constraint games_skill_level_valid check (skill_level in ('beginner', 'intermediate', 'advanced', 'all_levels')),
  atmosphere text not null
    constraint games_atmosphere_valid check (atmosphere in ('casual', 'competitive')),
  max_players smallint not null
    constraint games_max_players_range check (max_players between 2 and 30),
  status text not null default 'active'
    constraint games_status_valid check (status in ('active', 'removed')),
  create_request_id uuid not null,
  create_request_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references public.profiles (id) on delete restrict,
  constraint games_location_offers_sport foreign key (location_id, sport_id)
    references public.location_sports (location_id, sport_id) on delete restrict,
  constraint games_removal_consistent check (
    (status = 'active' and removed_at is null and removed_by is null)
    or (status = 'removed' and removed_at is not null)
  ),
  constraint games_create_request_unique unique (organizer_id, create_request_id)
);
comment on table public.games is 'Writes only through create_game/update_game (and future moderation). Status past/full/open is derived (D05).';
comment on column public.games.create_request_hash is 'md5 of normalized create input; same request_id with a different payload is IDEMPOTENCY_CONFLICT.';

create index games_status_starts_idx on public.games (status, starts_at, id);
create index games_sport_starts_idx on public.games (sport_id, starts_at) where status = 'active';
create index games_location_starts_idx on public.games (location_id, starts_at) where status = 'active';
create index games_organizer_idx on public.games (organizer_id);

create function app_private.games_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  if new.id is distinct from old.id
     or new.organizer_id is distinct from old.organizer_id
     or new.create_request_id is distinct from old.create_request_id
     or new.create_request_hash is distinct from old.create_request_hash
     or new.created_at is distinct from old.created_at then
    raise exception using errcode = '42501', message = 'games_immutable_columns',
      detail = 'Organizer, request identity and creation time cannot change.';
  end if;

  -- The UPDATE already holds this row's lock, so the count cannot change underneath us.
  if new.max_players < old.max_players then
    select count(*) into v_count from public.participations where game_id = new.id;
    if new.max_players < v_count then
      perform app_private.raise_app_error('VALIDATION',
        format('%s players have already joined, so capacity cannot be lower than that.', v_count),
        jsonb_build_object('max_players', jsonb_build_array(format('Must be at least %s (current players).', v_count))));
    end if;
  end if;

  -- A06: updated_at moves only when an editable field changes, so "Updated" is never shown spuriously.
  if (new.title, new.sport_id, new.description, new.starts_at, new.location_id, new.skill_level, new.atmosphere, new.max_players)
     is distinct from
     (old.title, old.sport_id, old.description, old.starts_at, old.location_id, old.skill_level, old.atmosphere, old.max_players) then
    new.updated_at := now();
  else
    new.updated_at := old.updated_at;
  end if;
  return new;
end;
$$;

create trigger games_before_update
  before update on public.games
  for each row execute function app_private.games_before_update();

create function app_private.games_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.status := 'active';
  new.removed_at := null;
  new.removed_by := null;
  new.created_at := now();
  new.updated_at := new.created_at;
  return new;
end;
$$;

create trigger games_before_insert
  before insert on public.games
  for each row execute function app_private.games_before_insert();

-- ---------------------------------------------------------------------------------------------
-- participations
-- ---------------------------------------------------------------------------------------------
create table public.participations (
  game_id uuid not null references public.games (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (game_id, user_id)
);
comment on table public.participations is 'Membership rows; counts are always computed from these rows. Writes only through RPCs.';
create index participations_user_game_idx on public.participations (user_id, game_id);

-- Capacity and lifecycle guard for every insert path. Locks the game row (same lock as the RPCs).
create function app_private.participations_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_game record;
  v_count integer;
begin
  select id, status, starts_at, max_players into v_game
    from public.games where id = new.game_id for update;
  if not found or v_game.status <> 'active' then
    perform app_private.raise_app_error('NOT_FOUND', 'This game is not available.');
  end if;
  if v_game.starts_at <= now() then
    perform app_private.raise_app_error('STARTED', 'This game has already started.');
  end if;
  select count(*) into v_count from public.participations where game_id = new.game_id;
  if v_count >= v_game.max_players then
    perform app_private.raise_app_error('FULL', 'This game is full.');
  end if;
  new.joined_at := now();
  return new;
end;
$$;

create trigger participations_before_insert
  before insert on public.participations
  for each row execute function app_private.participations_before_insert();

create function app_private.participations_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = '42501', message = 'participations_immutable',
    detail = 'Memberships cannot be modified; join or leave instead.';
end;
$$;

create trigger participations_before_update
  before update on public.participations
  for each row execute function app_private.participations_before_update();

-- The organizer counts as a player and can never be removed from their own game (D03/A04).
-- During a cascading game delete the parent row is already gone, so cleanup still works.
create function app_private.participations_before_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_organizer uuid;
begin
  select organizer_id into v_organizer from public.games where id = old.game_id for update;
  if found and v_organizer = old.user_id then
    perform app_private.raise_app_error('FORBIDDEN', 'The organizer cannot leave their own game.');
  end if;
  return old;
end;
$$;

create trigger participations_before_delete
  before delete on public.participations
  for each row execute function app_private.participations_before_delete();

-- Every game must have its organizer membership by commit time (creation is atomic).
create function app_private.games_require_organizer_membership()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.games where id = new.id)
     and not exists (select 1 from public.participations where game_id = new.id and user_id = new.organizer_id) then
    raise exception using errcode = '23514', message = 'games_organizer_membership_required',
      detail = 'A game must be created together with its organizer membership.';
  end if;
  return null;
end;
$$;

create constraint trigger games_require_organizer_membership
  after insert on public.games
  deferrable initially deferred
  for each row execute function app_private.games_require_organizer_membership();

-- ---------------------------------------------------------------------------------------------
-- messages (FR-10; table only — default-deny until Stage/phase 10 adds policies and RPCs)
-- ---------------------------------------------------------------------------------------------
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete restrict,
  author_id uuid not null references public.profiles (id) on delete restrict,
  body text not null
    constraint messages_body_length check (char_length(body) between 1 and 2000 and body = app_private.trim_text(body)),
  request_id uuid not null,
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references public.profiles (id) on delete restrict,
  constraint messages_author_request_unique unique (author_id, request_id),
  constraint messages_removal_consistent check (removed_by is null or removed_at is not null)
);
create index messages_game_order_idx on public.messages (game_id, created_at, id);

-- ---------------------------------------------------------------------------------------------
-- reports (FR-12; table only — default-deny until phase 11)
-- Exactly one typed foreign key target; no unchecked polymorphic id.
-- ---------------------------------------------------------------------------------------------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete restrict,
  game_id uuid references public.games (id) on delete restrict,
  message_id uuid references public.messages (id) on delete restrict,
  reason text not null
    constraint reports_reason_length check (char_length(reason) between 1 and 1000 and reason = app_private.trim_text(reason)),
  status text not null default 'pending'
    constraint reports_status_valid check (status in ('pending', 'dismissed', 'removed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete restrict,
  constraint reports_exactly_one_target check (num_nonnulls(game_id, message_id) = 1),
  constraint reports_resolution_consistent check (
    (status = 'pending' and resolved_at is null and resolved_by is null)
    or (status <> 'pending' and resolved_at is not null and resolved_by is not null)
  )
);
create unique index reports_reporter_game_unique on public.reports (reporter_id, game_id) where game_id is not null;
create unique index reports_reporter_message_unique on public.reports (reporter_id, message_id) where message_id is not null;
create index reports_status_created_idx on public.reports (status, created_at, id);
create index reports_game_idx on public.reports (game_id) where game_id is not null;
create index reports_message_idx on public.reports (message_id) where message_id is not null;
