-- Bronco Pickup — remove the NFR-02 load-test accounts and everything they created (Stage 13).
--
-- Run in the hosted project's SQL editor after the load test (and locally after a dry run).
-- Touches only accounts named bp-loadtest-NN@cpp.edu, the games they organize, the messages in
-- those games or written by them, and reports about any of these. Other students who joined a
-- load-test game lose only that membership. Ends with counts that must all be 0.

begin;

create temporary table load_users on commit drop as
  select id from auth.users where email ~ '^bp-loadtest-[0-9]{2}@cpp\.edu$';
create temporary table load_games on commit drop as
  select id from public.games where organizer_id in (select id from load_users);
create temporary table load_messages on commit drop as
  select id from public.messages
  where game_id in (select id from load_games) or author_id in (select id from load_users);

delete from public.reports
where reporter_id in (select id from load_users)
   or game_id in (select id from load_games)
   or message_id in (select id from load_messages);
delete from public.messages where id in (select id from load_messages);
-- Participations in these games go with them (on delete cascade).
delete from public.games where id in (select id from load_games);
-- Profiles, identities, sessions and remaining participations go with the auth user (on delete cascade).
delete from auth.users where id in (select id from load_users);

commit;

select
  (select count(*) from auth.users where email ~ '^bp-loadtest-[0-9]{2}@cpp\.edu$') as accounts_left,
  (select count(*) from public.games where title like 'LOAD TEST%') as games_left,
  (select count(*) from public.messages where body like 'load test %') as messages_left;
