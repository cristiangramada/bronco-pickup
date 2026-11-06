-- Bronco Pickup — Stage 2, migration 4: least-privilege grants and row level security.
-- Actor matrix: docs/data-and-api-contracts.md "Actor and operation authorization", amended by A03
-- (visitors see counts only — no names, avatars, organizer ids or rosters).
--
-- Supabase normally grants ALL on new public tables/functions to anon, authenticated and service_role.
-- We revoke those defaults (here and for future objects) and grant only what each role needs.
-- service_role gets no table privileges: trusted maintenance runs as the database owner, and the
-- secret key is used only for Auth admin calls in local test/seed scripts.

revoke all on all tables in schema public from anon, authenticated, service_role;
revoke all on all sequences in schema public from anon, authenticated, service_role;
revoke all on all functions in schema public from public, anon, authenticated, service_role;

alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated, service_role;
alter default privileges for role postgres in schema app_private revoke execute on functions from public;

-- Re-grant the one public function created before this migration.
grant execute on function public.ensure_profile() to authenticated;

alter table public.sports enable row level security;
alter table public.locations enable row level security;
alter table public.location_sports enable row level security;
alter table public.profiles enable row level security;
alter table public.games enable row level security;
alter table public.participations enable row level security;
alter table public.messages enable row level security;
alter table public.reports enable row level security;

-- Reference data: public, read-only.
grant select on public.sports, public.locations, public.location_sports to anon, authenticated;
create policy sports_read on public.sports for select to anon, authenticated using (true);
create policy locations_read on public.locations for select to anon, authenticated using (true);
create policy location_sports_read on public.location_sports for select to anon, authenticated using (true);

-- Games: anyone may read active games' public fields. Visitors do not get organizer_id (A03);
-- request-identity and moderation columns are never readable directly. Removed games are hidden
-- from ordinary roles (administrator review arrives with moderation). No direct writes: create/edit
-- go through create_game / update_game.
grant select (id, title, sport_id, description, starts_at, location_id, skill_level, atmosphere, max_players,
              status, created_at, updated_at)
  on public.games to anon;
grant select (id, organizer_id, title, sport_id, description, starts_at, location_id, skill_level, atmosphere,
              max_players, status, created_at, updated_at)
  on public.games to authenticated;
create policy games_read_active on public.games for select to anon, authenticated
  using (status = 'active');

-- Participations: a student sees only their own membership rows (My Games). Rosters and counts are
-- served by get_game(), which applies the A03 projection. No direct writes: join_game / leave_game.
grant select on public.participations to authenticated;
create policy participations_read_own on public.participations for select to authenticated
  using (user_id = (select auth.uid()));

-- Profiles: a student reads and edits only their own full profile. Column-level grants keep id,
-- role and timestamps out of reach; the trigger guards role even for privileged writers.
-- Inserts happen only through the bootstrap trigger / ensure_profile().
grant select on public.profiles to authenticated;
grant update (display_name, avatar_path, bio, preferred_sports, skill_levels) on public.profiles to authenticated;
create policy profiles_read_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid()) and (select app_private.is_eligible_student()))
  with check (id = (select auth.uid()) and (select app_private.is_eligible_student()));

-- Messages and reports: RLS on, no grants, no policies → default deny for every API role until
-- the messaging (phase 10) and moderation (phase 11) policy paths are implemented and tested.
