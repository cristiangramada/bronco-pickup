-- Bronco Pickup — Stage 7: join/leave hardening and membership-derived message permission.
-- Contracts: docs/data-and-api-contracts.md "Transaction contracts" (join_game, leave_game), D03, D05,
-- D08, A04. Stage 2's join_game/leave_game keep their signatures, grants and locking protocol; only the
-- start-time check changes.

-- ---------------------------------------------------------------------------------------------
-- Start-time check after the lock (D05: joining and leaving stop at the start).
--
-- now() is the transaction's start time. A join that began just before kickoff and then waited for
-- the game lock (behind other joins, an edit or a removal) would compare the start against that
-- earlier instant and could commit after the game started. clock_timestamp() is read after the lock
-- is held, so the check uses the time the decision is actually made.
-- ---------------------------------------------------------------------------------------------

create or replace function public.join_game(p_game_id uuid)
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
  if v_game.starts_at <= clock_timestamp() then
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

create or replace function public.leave_game(p_game_id uuid)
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
  if v_game.starts_at <= clock_timestamp() then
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

-- CREATE OR REPLACE keeps the existing privileges; restated so this file alone shows them.
revoke all on function public.join_game(uuid) from public, anon, authenticated, service_role;
revoke all on function public.leave_game(uuid) from public, anon, authenticated, service_role;
grant execute on function public.join_game(uuid) to authenticated;
grant execute on function public.leave_game(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Message permission (D08) is derived from the current membership row on every check. There is no
-- stored grant, token or cached flag, so leave_game's delete revokes room access in the same commit.
-- Phase 10 attaches these to the messages policies/RPCs (and grants EXECUTE then); until then
-- messages stay default-deny and these helpers are not executable by any API role.
-- ---------------------------------------------------------------------------------------------

-- Read: a current participant of an active game, including after it started (D05: past history stays
-- readable to current participants). Removed games deny everyone ordinary access.
create function app_private.can_read_game_messages(p_game_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select app_private.is_eligible_student()
     and exists (
       select 1
         from public.participations pa
         join public.games g on g.id = pa.game_id
        where pa.game_id = p_game_id
          and pa.user_id = (select auth.uid())
          and g.status = 'active')
$$;

-- Post: a current participant of an active game that hasn't started.
create function app_private.can_post_game_message(p_game_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select app_private.can_read_game_messages(p_game_id)
     and exists (select 1 from public.games g where g.id = p_game_id and g.starts_at > clock_timestamp())
$$;

revoke all on function app_private.can_read_game_messages(uuid) from public, anon, authenticated, service_role;
revoke all on function app_private.can_post_game_message(uuid) from public, anon, authenticated, service_role;
