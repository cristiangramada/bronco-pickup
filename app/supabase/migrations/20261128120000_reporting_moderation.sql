-- Bronco Pickup — Stage 12: reporting and administrator moderation.
-- Reports and moderation evidence remain private. Ordinary clients use only the RPCs below.

create or replace function public.submit_report(p_target_type text, p_target_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid()); v_reason text := app_private.trim_text(p_reason); v_report public.reports;
begin
  if v_uid is null or not app_private.is_eligible_student() then
    perform app_private.raise_app_error('UNAUTHENTICATED', 'Sign in with your CPP account to report content.');
  end if;
  if p_target_type not in ('game', 'message') or p_target_id is null then
    perform app_private.raise_app_error('NOT_FOUND', 'This content is not available to report.');
  end if;
  if v_reason is null or char_length(v_reason) < 1 or char_length(v_reason) > 1000 then
    perform app_private.raise_app_error('VALIDATION', 'Tell us why you are reporting this content.', jsonb_build_object('reason', jsonb_build_array('Use 1 to 1000 characters.')));
  end if;
  if p_target_type = 'game' then
    if not exists (select 1 from public.games g where g.id = p_target_id and g.status = 'active') then
      perform app_private.raise_app_error('NOT_FOUND', 'This content is not available to report.');
    end if;
    insert into public.reports (reporter_id, game_id, reason) values (v_uid, p_target_id, v_reason)
      on conflict (reporter_id, game_id) where game_id is not null do nothing returning * into v_report;
  else
    if not exists (select 1 from public.messages m where m.id = p_target_id and m.removed_at is null and app_private.can_read_game_messages(m.game_id)) then
      perform app_private.raise_app_error('NOT_FOUND', 'This content is not available to report.');
    end if;
    insert into public.reports (reporter_id, message_id, reason) values (v_uid, p_target_id, v_reason)
      on conflict (reporter_id, message_id) where message_id is not null do nothing returning * into v_report;
  end if;
  if v_report.id is null then
    select * into v_report from public.reports r where r.reporter_id = v_uid
      and ((p_target_type = 'game' and r.game_id = p_target_id) or (p_target_type = 'message' and r.message_id = p_target_id));
  end if;
  return jsonb_build_object('id', v_report.id);
end;
$$;

create or replace function public.list_reports(p_status text default 'pending', p_limit integer default 30)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_rows jsonb;
begin
  if not app_private.is_administrator() then perform app_private.raise_app_error('FORBIDDEN', 'Only administrators can review reports.'); end if;
  if p_status not in ('pending', 'resolved', 'all') or p_limit is null or p_limit < 1 or p_limit > 100 then perform app_private.raise_app_error('VALIDATION', 'Some report options are not valid.'); end if;
  -- The page limit applies to the report rows (inner query), not to the single aggregated row.
  select coalesce(jsonb_agg(page.item order by page.created_at desc, page.id desc), '[]'::jsonb) into v_rows
    from (
      select r.id, r.created_at, jsonb_build_object(
        'id', r.id, 'target_type', case when r.game_id is null then 'message' else 'game' end, 'target_id', coalesce(r.game_id, r.message_id),
        'reason', r.reason, 'status', r.status, 'created_at', r.created_at, 'resolved_at', r.resolved_at, 'resolved_by', r.resolved_by,
        'game', case when g.id is null then null else jsonb_build_object('id', g.id, 'title', g.title, 'status', g.status, 'starts_at', g.starts_at) end,
        'message', case when m.id is null then null else jsonb_build_object('id', m.id, 'body', m.body, 'created_at', m.created_at, 'author', jsonb_build_object('id', mp.id, 'display_name', mp.display_name)) end
      ) as item
        from public.reports r left join public.games g on g.id = r.game_id left join public.messages m on m.id = r.message_id left join public.profiles mp on mp.id = m.author_id
       where (p_status = 'all' or (p_status = 'resolved' and r.status <> 'pending') or r.status = p_status)
       order by r.created_at desc, r.id desc
       limit p_limit
    ) page;
  return jsonb_build_object('items', v_rows);
end;
$$;

create or replace function public.resolve_report(p_report_id uuid, p_action text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_report public.reports; v_game_id uuid; v_already_removed boolean := false;
begin
  if not app_private.is_administrator() then perform app_private.raise_app_error('FORBIDDEN', 'Only administrators can resolve reports.'); end if;
  if p_action not in ('dismiss', 'remove') or p_report_id is null then perform app_private.raise_app_error('VALIDATION', 'Choose a valid moderation action.'); end if;
  select * into v_report from public.reports where id = p_report_id for update;
  if not found then perform app_private.raise_app_error('NOT_FOUND', 'This report is not available.'); end if;
  if v_report.status <> 'pending' then
    if (p_action = 'dismiss' and v_report.status = 'dismissed') or (p_action = 'remove' and v_report.status = 'removed') then return jsonb_build_object('id', v_report.id, 'status', v_report.status, 'unchanged', true); end if;
    perform app_private.raise_app_error('VERSION_CONFLICT', 'Another administrator already resolved this report.');
  end if;
  v_game_id := coalesce(v_report.game_id, (select m.game_id from public.messages m where m.id = v_report.message_id));
  if v_game_id is null then perform app_private.raise_app_error('NOT_FOUND', 'The reported content is no longer available.'); end if;
  perform 1 from public.games where id = v_game_id for update;
  if p_action = 'remove' then
    if v_report.game_id is not null then update public.games set status = 'removed', removed_at = coalesce(removed_at, now()), removed_by = coalesce(removed_by, v_uid) where id = v_report.game_id;
    else select exists(select 1 from public.messages where id = v_report.message_id and removed_at is not null) into v_already_removed; update public.messages set removed_at = coalesce(removed_at, now()), removed_by = coalesce(removed_by, v_uid) where id = v_report.message_id; end if;
  end if;
  update public.reports set status = case when p_action = 'remove' then 'removed' else 'dismissed' end, resolved_at = now(), resolved_by = v_uid where id = v_report.id;
  return jsonb_build_object('id', v_report.id, 'status', case when p_action = 'remove' then 'removed' else 'dismissed' end, 'unchanged', false, 'target_was_already_removed', v_already_removed);
end;
$$;

revoke all on function public.submit_report(text, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.submit_report(text, uuid, text) to authenticated;
revoke all on function public.list_reports(text, integer) from public, anon, authenticated, service_role;
grant execute on function public.list_reports(text, integer) to authenticated;
revoke all on function public.resolve_report(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.resolve_report(uuid, text) to authenticated;
