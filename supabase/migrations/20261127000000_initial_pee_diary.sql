begin;

create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  color text,
  created_at timestamptz not null default now(),
  constraint players_name_allowed check (name in ('Mert', 'Durdu', 'Ali', 'Cengiz')),
  constraint players_color_hex check (color is null or color ~ '^#[0-9a-f]{6}$')
);

create table if not exists private.player_secrets (
  player_id uuid primary key references public.players(id) on delete cascade,
  pin_hash text not null,
  updated_at timestamptz not null default now()
);

create unique index if not exists players_color_unique_idx
  on public.players (lower(color))
  where color is not null;

create table if not exists public.player_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists player_accounts_player_id_idx
  on public.player_accounts (player_id);

create table if not exists public.daily_marks (
  id bigint generated always as identity primary key,
  marked_day date not null,
  minute_of_day smallint not null,
  player_id uuid not null references public.players(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint daily_marks_minute_range check (minute_of_day between 0 and 1439),
  constraint daily_marks_player_minute_unique unique (marked_day, minute_of_day, player_id)
);

create index if not exists daily_marks_day_minute_idx
  on public.daily_marks (marked_day desc, minute_of_day desc);

create index if not exists daily_marks_player_day_minute_idx
  on public.daily_marks (player_id, marked_day desc, minute_of_day desc);

create table if not exists public.activity_events (
  id bigint generated always as identity primary key,
  marked_day date not null,
  minute_of_day smallint not null,
  player_id uuid not null references public.players(id) on delete cascade,
  action text not null,
  created_at timestamptz not null default now(),
  constraint activity_events_minute_range check (minute_of_day between 0 and 1439),
  constraint activity_events_action_allowed check (action in ('mark', 'unmark'))
);

create index if not exists activity_events_day_created_idx
  on public.activity_events (marked_day, created_at desc);

create index if not exists activity_events_player_id_idx
  on public.activity_events (player_id);

insert into public.players (name)
values ('Mert'), ('Durdu'), ('Ali'), ('Cengiz')
on conflict (name) do nothing;

alter table public.players enable row level security;
alter table private.player_secrets enable row level security;
alter table public.player_accounts enable row level security;
alter table public.daily_marks enable row level security;
alter table public.activity_events enable row level security;

drop policy if exists players_read_authenticated on public.players;
create policy players_read_authenticated
  on public.players
  for select
  to authenticated
  using (true);

drop policy if exists player_accounts_read_own on public.player_accounts;
create policy player_accounts_read_own
  on public.player_accounts
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists daily_marks_read_authenticated on public.daily_marks;
create policy daily_marks_read_authenticated
  on public.daily_marks
  for select
  to authenticated
  using (true);

drop policy if exists activity_events_read_authenticated on public.activity_events;
create policy activity_events_read_authenticated
  on public.activity_events
  for select
  to authenticated
  using (true);

revoke all on table public.players from public, anon, authenticated;
revoke all on table public.player_accounts from public, anon, authenticated;
revoke all on table public.daily_marks from public, anon, authenticated;
revoke all on table public.activity_events from public, anon, authenticated;

grant select on table public.players to authenticated;
grant select on table public.player_accounts to authenticated;
grant select on table public.daily_marks to authenticated;
grant select on table public.activity_events to authenticated;

create or replace function public.login_player(p_name text, p_pin text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_player_id uuid;
  v_pin_hash text;
begin
  if v_user_id is null then
    raise exception 'Önce Supabase oturumu açılmalı.' using errcode = '28000';
  end if;

  if p_pin is null or p_pin !~ '^[0-9]{4}$' then
    raise exception 'PIN dört rakam olmalı.' using errcode = '22023';
  end if;

  select p.id, s.pin_hash
    into v_player_id, v_pin_hash
  from public.players p
  left join private.player_secrets s on s.player_id = p.id
  where lower(p.name) = lower(trim(p_name))
  for update of p;

  if v_player_id is null then
    raise exception 'Oyuncu bulunamadı.' using errcode = '22023';
  end if;

  if v_pin_hash is null then
    insert into private.player_secrets (player_id, pin_hash)
    values (v_player_id, extensions.crypt(p_pin, extensions.gen_salt('bf')))
    on conflict (player_id)
    do update set pin_hash = excluded.pin_hash, updated_at = now();
  elsif extensions.crypt(p_pin, v_pin_hash) <> v_pin_hash then
    raise exception 'İsim veya PIN doğru değil.' using errcode = '28000';
  end if;

  insert into public.player_accounts (user_id, player_id)
  values (v_user_id, v_player_id)
  on conflict (user_id)
  do update set player_id = excluded.player_id;

  return v_player_id;
end;
$$;

create or replace function public.choose_player_color(p_color text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_player_id uuid;
  v_color text := lower(trim(p_color));
begin
  if v_user_id is null then
    raise exception 'Oturum bulunamadı.' using errcode = '28000';
  end if;

  if v_color !~ '^#[0-9a-f]{6}$' then
    raise exception 'Geçerli bir HEX renk seç.' using errcode = '22023';
  end if;

  select player_id into v_player_id
  from public.player_accounts
  where user_id = v_user_id;

  if v_player_id is null then
    raise exception 'Önce oyuncu girişi yap.' using errcode = '28000';
  end if;

  if exists (
    select 1 from public.players
    where lower(color) = v_color and id <> v_player_id
  ) then
    raise exception 'Bu renk başka bir oyuncu tarafından kullanılıyor.' using errcode = '23505';
  end if;

  update public.players set color = v_color where id = v_player_id;
end;
$$;

create or replace function public.mark_minute(p_day date, p_minute integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_player_id uuid;
  v_today date := (now() at time zone 'Europe/Istanbul')::date;
  v_now_minute integer := extract(hour from now() at time zone 'Europe/Istanbul')::integer * 60
    + extract(minute from now() at time zone 'Europe/Istanbul')::integer;
begin
  if v_user_id is null then
    raise exception 'Oturum bulunamadı.' using errcode = '28000';
  end if;

  if p_day is null or p_minute is null or p_minute not between 0 and 1439 then
    raise exception 'Geçerli bir tarih ve dakika seç.' using errcode = '22023';
  end if;

  if p_day > v_today or (p_day = v_today and p_minute > v_now_minute) then
    raise exception 'Gelecekteki bir dakika kaydedilemez.' using errcode = '22023';
  end if;

  select player_id into v_player_id
  from public.player_accounts
  where user_id = v_user_id;

  if v_player_id is null then
    raise exception 'Önce oyuncu girişi yap.' using errcode = '28000';
  end if;

  insert into public.daily_marks (marked_day, minute_of_day, player_id)
  values (p_day, p_minute, v_player_id);

  insert into public.activity_events (marked_day, minute_of_day, player_id, action)
  values (p_day, p_minute, v_player_id, 'mark');
end;
$$;

create or replace function public.unmark_minute(p_day date, p_minute integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_player_id uuid;
  v_deleted_id bigint;
begin
  if v_user_id is null then
    raise exception 'Oturum bulunamadı.' using errcode = '28000';
  end if;

  if p_day is null or p_minute is null or p_minute not between 0 and 1439 then
    raise exception 'Geçerli bir tarih ve dakika seç.' using errcode = '22023';
  end if;

  select player_id into v_player_id
  from public.player_accounts
  where user_id = v_user_id;

  if v_player_id is null then
    raise exception 'Önce oyuncu girişi yap.' using errcode = '28000';
  end if;

  delete from public.daily_marks
  where marked_day = p_day
    and minute_of_day = p_minute
    and player_id = v_player_id
  returning id into v_deleted_id;

  if v_deleted_id is null then
    raise exception 'Silinecek kayıt bulunamadı.' using errcode = 'P0002';
  end if;

  insert into public.activity_events (marked_day, minute_of_day, player_id, action)
  values (p_day, p_minute, v_player_id, 'unmark');
end;
$$;

create or replace function public.undo_last_mark()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_player_id uuid;
  v_mark_id bigint;
  v_marked_day date;
  v_minute integer;
begin
  if v_user_id is null then
    raise exception 'Oturum bulunamadı.' using errcode = '28000';
  end if;

  select player_id into v_player_id
  from public.player_accounts
  where user_id = v_user_id;

  if v_player_id is null then
    raise exception 'Önce oyuncu girişi yap.' using errcode = '28000';
  end if;

  select id, marked_day, minute_of_day
    into v_mark_id, v_marked_day, v_minute
  from public.daily_marks
  where player_id = v_player_id
  order by marked_day desc, minute_of_day desc, created_at desc
  limit 1
  for update;

  if v_mark_id is null then
    raise exception 'Geri alınacak kayıt bulunamadı.' using errcode = 'P0002';
  end if;

  delete from public.daily_marks where id = v_mark_id;

  insert into public.activity_events (marked_day, minute_of_day, player_id, action)
  values (v_marked_day, v_minute, v_player_id, 'unmark');
end;
$$;

revoke execute on function public.login_player(text, text) from public, anon;
revoke execute on function public.choose_player_color(text) from public, anon;
revoke execute on function public.mark_minute(date, integer) from public, anon;
revoke execute on function public.unmark_minute(date, integer) from public, anon;
revoke execute on function public.undo_last_mark() from public, anon;

grant execute on function public.login_player(text, text) to authenticated;
grant execute on function public.choose_player_color(text) to authenticated;
grant execute on function public.mark_minute(date, integer) to authenticated;
grant execute on function public.unmark_minute(date, integer) to authenticated;
grant execute on function public.undo_last_mark() to authenticated;

do $$
declare
  v_table text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach v_table in array array['players', 'daily_marks', 'activity_events']
    loop
      if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = v_table
      ) then
        execute format('alter publication supabase_realtime add table public.%I', v_table);
      end if;
    end loop;
  end if;
end;
$$;

notify pgrst, 'reload schema';

commit;
