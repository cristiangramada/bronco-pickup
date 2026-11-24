-- Bronco Pickup — Stage 10: remove the atmosphere field from games.
--
-- The initial release migrations are intentionally historical.  This migration rewrites the
-- existing function definitions before removing the column, so an already-created local or hosted
-- database follows the same path as a fresh reset without editing an earlier migration.

do $$
declare
  v_def text;
begin
  -- The trigger compares only fields that remain editable.
  select pg_get_functiondef(to_regprocedure('app_private.games_before_update()')) into v_def;
  v_def := replace(v_def,
    'new.title, new.sport_id, new.description, new.starts_at, new.location_id, new.skill_level, new.atmosphere, new.max_players',
    'new.title, new.sport_id, new.description, new.starts_at, new.location_id, new.skill_level, new.max_players');
  v_def := replace(v_def,
    'old.title, old.sport_id, old.description, old.starts_at, old.location_id, old.skill_level, old.atmosphere, old.max_players',
    'old.title, old.sport_id, old.description, old.starts_at, old.location_id, old.skill_level, old.max_players');
  execute v_def;

  -- Keep the private parser's historical output slot for compatibility, but stop accepting,
  -- validating or normalizing atmosphere.  The application no longer sends the slot.
  select pg_get_functiondef(to_regprocedure('app_private.parse_game_input(jsonb)')) into v_def;
  v_def := replace(v_def, ', ''skill_level'', ''atmosphere'', ''max_players''', ', ''skill_level'', ''max_players''');
  v_def := replace(v_def, E'  if jsonb_typeof(p_input -> ''atmosphere'') is distinct from ''string''\n     or (p_input ->> ''atmosphere'') not in (''casual'', ''competitive'') then\n    v_errors := v_errors || jsonb_build_object(''atmosphere'', jsonb_build_array(''Choose an atmosphere.''));\n  else\n    atmosphere := p_input ->> ''atmosphere'';\n  end if;\n', '');
  v_def := replace(v_def, ', ''location'', location_id, ''skill_level'', skill_level, ''atmosphere'', atmosphere, ''max_players'', max_players)', ', ''location'', location_id, ''skill_level'', skill_level, ''max_players'', max_players)');
  execute v_def;

  -- Remove the field from all game DTOs and writes.
  select pg_get_functiondef(to_regprocedure('app_private.game_detail(uuid)')) into v_def;
  v_def := replace(v_def, 'v_game.atmosphere', 'null');
  v_def := regexp_replace(v_def, E',\\s*''atmosphere'',\\s*v_game\\.atmosphere,', ',', 1, 0, 'i');
  v_def := regexp_replace(v_def, E',[[:space:]]*''atmosphere''[[:space:]]*,[[:space:]]*null[[:space:]]*,', ',', 1, 0, 'i');
  execute v_def;

  select pg_get_functiondef(to_regprocedure('public.create_game(jsonb,uuid)')) into v_def;
  v_def := regexp_replace(v_def, E',\\s*atmosphere\\s*,\\s*max_players\\s*,', ', max_players,', 1, 0, 'i');
  v_def := regexp_replace(v_def, E',\\s*v_in\\.atmosphere\\s*,\\s*v_in\\.max_players\\s*,', ', v_in.max_players,', 1, 0, 'i');
  execute v_def;

  select pg_get_functiondef(to_regprocedure('public.update_game(uuid,jsonb,timestamptz)')) into v_def;
  v_def := regexp_replace(v_def, E',\\s*atmosphere\\s*=\\s*v_in\\.atmosphere', '', 1, 0, 'i');
  execute v_def;

  -- Recreate discovery without the removed atmosphere argument.
  select pg_get_functiondef(to_regprocedure('public.list_games(text,text,date,text,text,text,boolean,integer,timestamptz,uuid,text)')) into v_def;
  v_def := regexp_replace(v_def, E',\\s*p_atmosphere\\s+text\\s+DEFAULT\\s+NULL::text', '', 1, 0, 'i');
  v_def := replace(v_def, 'p_atmosphere', 'null');
  v_def := replace(v_def, 'g.atmosphere', 'null');
  v_def := replace(v_def, E'  if p_atmosphere is not null and p_atmosphere not in (''casual'', ''competitive'') then\n    v_errors := v_errors || jsonb_build_object(''atmosphere'', jsonb_build_array(''Choose an atmosphere.''));\n  end if;\n', '');
  v_def := replace(v_def, '       and (p_atmosphere is null or g.atmosphere = p_atmosphere)\n', '');
  v_def := regexp_replace(v_def, E',[[:space:]]*''atmosphere''[[:space:]]*,[[:space:]]*null[[:space:]]*,', ',', 1, 0, 'i');
  execute 'drop function public.list_games(text, text, date, text, text, text, boolean, integer, timestamptz, uuid, text)';
  execute v_def;
  revoke all on function public.list_games(text, text, date, text, text, boolean, integer, timestamptz, uuid, text) from public, anon, authenticated, service_role;
  grant execute on function public.list_games(text, text, date, text, text, boolean, integer, timestamptz, uuid, text) to anon, authenticated;

  select pg_get_functiondef(to_regprocedure('public.list_my_games(text,integer,timestamptz,uuid,text)')) into v_def;
  v_def := replace(v_def, 'g.atmosphere', 'null');
  v_def := regexp_replace(v_def, E',\\s*''atmosphere'',\\s*g\\.atmosphere,', ',', 1, 0, 'i');
  v_def := regexp_replace(v_def, E',[[:space:]]*''atmosphere''[[:space:]]*,[[:space:]]*null[[:space:]]*,', ',', 1, 0, 'i');
  execute v_def;
end;
$$;

alter table public.games drop constraint if exists games_atmosphere_valid;
alter table public.games drop column if exists atmosphere;

comment on function public.list_games(text, text, date, text, text, boolean, integer, timestamptz, uuid, text) is
  'FR-03/FR-04 discovery: future active games, search + five filters, open-spot filter before paging, keyset pages on (starts_at, id). A03 projection.';
