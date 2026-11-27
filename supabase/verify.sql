select
  to_regclass('public.players') is not null as players_exists,
  to_regclass('public.player_accounts') is not null as player_accounts_exists,
  to_regclass('public.daily_marks') is not null as daily_marks_exists,
  to_regclass('public.activity_events') is not null as activity_events_exists;

select relname as table_name, relrowsecurity as rls_enabled
from pg_class
where oid in (
  'public.players'::regclass,
  'public.player_accounts'::regclass,
  'public.daily_marks'::regclass,
  'public.activity_events'::regclass
)
order by relname;

select routine_name
from information_schema.routines
where routine_schema = 'public'
  and routine_name in (
    'login_player',
    'choose_player_color',
    'mark_minute',
    'unmark_minute',
    'undo_last_mark'
  )
order by routine_name;

select p.name, p.color, s.player_id is not null as pin_configured
from public.players p
left join private.player_secrets s on s.player_id = p.id
order by p.name;

select schemaname, tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and schemaname = 'public'
  and tablename in ('players', 'daily_marks', 'activity_events')
order by tablename;
