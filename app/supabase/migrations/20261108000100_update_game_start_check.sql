-- Bronco Pickup — Stage 9: update_game checks the start time after the lock.
-- Contracts: docs/data-and-api-contracts.md "Transaction contracts" (update_game), D05, A06.
-- Same signature, grants, locking protocol and result as Stage 2; only the two time checks change.
--
-- now() is the transaction's start time. An edit that began just before kickoff and then waited for
-- the game lock (behind joins, another edit or a removal) compared the start against that earlier
-- instant and could commit after the game had started, even moving a started game back into the
-- future. clock_timestamp() is read after the lock is held, so both checks (the current start and the
-- new start) use the time the decision is actually made. Same fix as join_game/leave_game in
-- 20261106000200_participation.sql.

create or replace function public.update_game(p_game_id uuid, p_input jsonb, p_expected_updated_at timestamptz)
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
  if v_game.starts_at <= clock_timestamp() then
    perform app_private.raise_app_error('STARTED', 'This game has already started and can no longer be edited.');
  end if;
  if p_expected_updated_at is null or v_game.updated_at <> p_expected_updated_at then
    perform app_private.raise_app_error('VERSION_CONFLICT',
      'This game was changed since you opened it. Reload to see the latest details.');
  end if;

  select * into v_in from app_private.parse_game_input(p_input);
  if v_in.starts_at <= clock_timestamp() then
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

-- CREATE OR REPLACE keeps the existing privileges; restated so this file alone shows them.
revoke all on function public.update_game(uuid, jsonb, timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.update_game(uuid, jsonb, timestamptz) to authenticated;
