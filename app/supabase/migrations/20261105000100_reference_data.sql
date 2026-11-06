-- Bronco Pickup — Stage 2, migration 1: private schema and reference data.
-- Sources: docs/decision-log.md A07 (locations and sports, location→sport mapping) and D06.
-- Reference data lives in tables (not enums) so the team can correct names with a small migration.

-- Private helpers live outside the API-exposed schemas (only public/graphql_public are exposed).
create schema if not exists app_private;
revoke all on schema app_private from public;

-- Trim leading/trailing whitespace including newlines and tabs (plain btrim only removes spaces).
create function app_private.trim_text(p text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$ select btrim(p, E' \t\n\r\f\v') $$;

create table public.sports (
  id text primary key constraint sports_id_format check (id ~ '^[a-z][a-z0-9_]{1,39}$'),
  name text not null unique constraint sports_name_format check (char_length(name) between 1 and 60 and name = app_private.trim_text(name)),
  sort_order smallint not null unique
);

create table public.locations (
  id text primary key constraint locations_id_format check (id ~ '^[a-z][a-z0-9_]{1,39}$'),
  name text not null unique constraint locations_name_format check (char_length(name) between 1 and 80 and name = app_private.trim_text(name)),
  sort_order smallint not null unique
);

-- Which sports each location offers. games(location_id, sport_id) has a foreign key to this table,
-- so a game can never name a sport its location does not offer (create, update or direct writes).
create table public.location_sports (
  location_id text not null references public.locations (id) on delete restrict,
  sport_id text not null references public.sports (id) on delete restrict,
  primary key (location_id, sport_id)
);
create index location_sports_sport_idx on public.location_sports (sport_id);

comment on table public.sports is 'A07 sport list. Labels are the owner''s; they imply no facility access or reservation.';
comment on table public.locations is 'A07 campus locations. Demo labels; they imply no facility access or reservation.';
comment on table public.location_sports is 'A07 location→sport mapping enforced by games foreign key.';

insert into public.sports (id, name, sort_order) values
  ('basketball',    'Basketball',    1),
  ('volleyball',    'Volleyball',    2),
  ('indoor_soccer', 'Indoor Soccer', 3),
  ('soccer',        'Soccer',        4),
  ('badminton',     'Badminton',     5),
  ('pickleball',    'Pickleball',    6),
  ('racquetball',   'Racquetball',   7),
  ('squash',        'Squash',        8),
  ('rock_climbing', 'Rock Climbing', 9),
  ('swimming',      'Swimming',      10),
  ('tennis',        'Tennis',        11),
  ('flag_football', 'Flag Football', 12),
  ('frisbee',       'Frisbee',       13);

insert into public.locations (id, name, sort_order) values
  ('bric',                      'BRIC',                      1),
  ('tennis_courts',             'Tennis Courts',             2),
  ('auxiliary_athletics_field', 'Auxiliary Athletics Field', 3),
  ('bronco_commons',            'Bronco Commons',            4);

insert into public.location_sports (location_id, sport_id) values
  ('bric', 'basketball'), ('bric', 'volleyball'), ('bric', 'indoor_soccer'), ('bric', 'badminton'),
  ('bric', 'pickleball'), ('bric', 'racquetball'), ('bric', 'squash'), ('bric', 'rock_climbing'),
  ('bric', 'swimming'),
  ('tennis_courts', 'tennis'), ('tennis_courts', 'pickleball'),
  ('auxiliary_athletics_field', 'soccer'), ('auxiliary_athletics_field', 'flag_football'),
  ('auxiliary_athletics_field', 'frisbee'),
  ('bronco_commons', 'badminton'), ('bronco_commons', 'soccer'), ('bronco_commons', 'flag_football'),
  ('bronco_commons', 'frisbee');
