-- Bronco Pickup — Stage 11: participant-only game-room messaging.

-- Ordinary API roles may only read visible messages for a current participant.
drop policy if exists messages_participant_read on public.messages;
create policy messages_participant_read
  on public.messages for select
  to authenticated
  using (removed_at is null and app_private.can_read_game_messages(game_id));

drop policy if exists messages_participant_insert on public.messages;
create policy messages_participant_insert
  on public.messages for insert
  to authenticated
  with check (author_id = (select auth.uid()) and app_private.can_post_game_message(game_id));

-- RLS decides which rows are visible; these table privileges allow PostgREST to reach the
-- policies. Direct writes still require the policy above and the RPC remains the app's write path.
grant select, insert on public.messages to authenticated;
grant execute on function app_private.can_read_game_messages(uuid) to authenticated;
grant execute on function app_private.can_post_game_message(uuid) to authenticated;

create or replace function public.list_game_messages(
  p_game_id uuid,
  p_before_created_at timestamptz default null,
  p_before_id uuid default null,
  p_limit integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_errors jsonb := '{}'::jsonb;
  v_rows jsonb;
  v_next_created_at timestamptz;
  v_next_id uuid;
  v_count integer;
begin
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    v_errors := v_errors || jsonb_build_object('limit', jsonb_build_array('Use a message page size from 1 to 100.'));
  end if;
  if (p_before_created_at is null) <> (p_before_id is null) then
    v_errors := v_errors || jsonb_build_object('cursor', jsonb_build_array('Incomplete message cursor.'));
  end if;
  if v_errors <> '{}'::jsonb then
    perform app_private.raise_app_error('VALIDATION', 'Some message options are not valid.', v_errors);
  end if;
  if not app_private.can_read_game_messages(p_game_id) then
    perform app_private.raise_app_error('FORBIDDEN', 'Only current participants can read this game room.');
  end if;

  select count(*)::integer into v_count
    from (
      select m.id
        from public.messages m
       where m.game_id = p_game_id
         and m.removed_at is null
         and (p_before_created_at is null or (m.created_at, m.id) < (p_before_created_at, p_before_id))
       order by m.created_at desc, m.id desc
       limit p_limit + 1
    ) page_count;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', page.id,
           'body', page.body,
           'created_at', page.created_at,
           'author', jsonb_build_object('id', page.author_id, 'display_name', page.display_name, 'avatar_path', page.avatar_path))
         order by page.created_at, page.id), '[]'::jsonb)
    into v_rows
    from (
      select m.id, m.body, m.created_at, p.id as author_id, p.display_name, p.avatar_path
        from public.messages m
        join public.profiles p on p.id = m.author_id
       where m.game_id = p_game_id
         and m.removed_at is null
         and (p_before_created_at is null or (m.created_at, m.id) < (p_before_created_at, p_before_id))
       order by m.created_at desc, m.id desc
       limit p_limit
    ) page;

  if v_count > p_limit then
    select page.created_at, page.id into v_next_created_at, v_next_id
      from (
        select m.id, m.created_at
          from public.messages m
         where m.game_id = p_game_id
           and m.removed_at is null
           and (p_before_created_at is null or (m.created_at, m.id) < (p_before_created_at, p_before_id))
         order by m.created_at desc, m.id desc
         limit p_limit
      ) page
     order by page.created_at asc, page.id asc
     limit 1;
  end if;

  return jsonb_build_object(
    'items', v_rows,
    'next_cursor', case when v_next_id is null then null else jsonb_build_object('created_at', v_next_created_at, 'id', v_next_id) end);
end;
$$;

create or replace function public.send_message(p_game_id uuid, p_body text, p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_body text;
  v_id uuid;
  v_created_at timestamptz;
  v_existing public.messages;
begin
  if v_uid is null or not app_private.is_eligible_student() then
    perform app_private.raise_app_error('UNAUTHENTICATED', 'Sign in with your CPP account to send a message.');
  end if;
  if p_request_id is null then
    perform app_private.raise_app_error('VALIDATION', 'A request id is required.', jsonb_build_object('request_id', jsonb_build_array('Required.')));
  end if;
  v_body := app_private.trim_text(p_body);
  if v_body is null or char_length(v_body) < 1 or char_length(v_body) > 2000 then
    perform app_private.raise_app_error('VALIDATION', 'Message text needs attention.', jsonb_build_object('body', jsonb_build_array('Use 1 to 2000 characters.')));
  end if;

  perform 1 from public.games where id = p_game_id and status = 'active' for update;
  if not found then
    perform app_private.raise_app_error('NOT_FOUND', 'This game is not available.');
  end if;
  if not app_private.can_read_game_messages(p_game_id) then
    perform app_private.raise_app_error('FORBIDDEN', 'Only current participants can send messages in this game room.');
  end if;
  if not app_private.can_post_game_message(p_game_id) then
    perform app_private.raise_app_error('STARTED', 'Messages can no longer be sent after the game starts.');
  end if;

  insert into public.messages (game_id, author_id, body, request_id)
    values (p_game_id, v_uid, v_body, p_request_id)
    on conflict (author_id, request_id) do nothing
    returning id, created_at into v_id, v_created_at;

  if v_id is null then
    select * into v_existing from public.messages where author_id = v_uid and request_id = p_request_id;
    return jsonb_build_object('id', v_existing.id, 'game_id', v_existing.game_id, 'body', v_existing.body,
      'created_at', v_existing.created_at, 'author_id', v_existing.author_id, 'unchanged', true);
  end if;

  return jsonb_build_object('id', v_id, 'game_id', p_game_id, 'body', v_body,
    'created_at', v_created_at, 'author_id', v_uid, 'unchanged', false);
end;
$$;

revoke all on function public.list_game_messages(uuid, timestamptz, uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public.list_game_messages(uuid, timestamptz, uuid, integer) to authenticated;
revoke all on function public.send_message(uuid, text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.send_message(uuid, text, uuid) to authenticated;
