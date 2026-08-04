-- Run this once in Supabase > SQL Editor.
-- It creates the app tables, security policies, profile trigger, and seeds the 12-week plan.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  role text not null default 'runner' check (role in ('runner','coach')),
  created_at timestamptz not null default now()
);

create table if not exists public.training_sessions (
  id uuid primary key default gen_random_uuid(),
  week_no integer not null,
  session_date date not null,
  day_name text not null,
  title text not null,
  distance_text text,
  details text,
  theme text,
  session_type text not null default 'run' check (session_type in ('run','rest','race')),
  coach_note text,
  created_at timestamptz not null default now()
);

create table if not exists public.session_progress (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.training_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  completed boolean not null default false,
  completed_at timestamptz,
  runner_note text,
  garmin_activity_id text,
  garmin_payload jsonb,
  updated_at timestamptz not null default now(),
  unique(session_id,user_id)
);

alter table public.profiles enable row level security;
alter table public.training_sessions enable row level security;
alter table public.session_progress enable row level security;

drop policy if exists "profile self read" on public.profiles;
create policy "profile self read" on public.profiles for select using (auth.uid() = id);

drop policy if exists "authenticated can read sessions" on public.training_sessions;
create policy "authenticated can read sessions" on public.training_sessions for select to authenticated using (true);

drop policy if exists "coach can update sessions" on public.training_sessions;
create policy "coach can update sessions" on public.training_sessions for update to authenticated
using (exists (select 1 from public.profiles p where p.id=auth.uid() and p.role='coach'))
with check (exists (select 1 from public.profiles p where p.id=auth.uid() and p.role='coach'));

drop policy if exists "runner reads own progress coach reads all" on public.session_progress;
create policy "runner reads own progress coach reads all" on public.session_progress for select to authenticated
using (
  user_id=auth.uid()
  or exists (select 1 from public.profiles p where p.id=auth.uid() and p.role='coach')
);

drop policy if exists "users insert own progress" on public.session_progress;
create policy "users insert own progress" on public.session_progress for insert to authenticated
with check (user_id=auth.uid());

drop policy if exists "users update own progress" on public.session_progress;
create policy "users update own progress" on public.session_progress for update to authenticated
using (user_id=auth.uid()) with check (user_id=auth.uid());

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,display_name,role)
  values(new.id,coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)),'runner')
  on conflict(id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

truncate table public.training_sessions restart identity cascade;
insert into public.training_sessions
(week_no,session_date,day_name,title,distance_text,details,theme,session_type)
values
(1,'2026-08-17','Mon','Easy aerobic','8 km','Easy, conversational','Foundation','run'),
(1,'2026-08-18','Tue','Quality','10 km','6 × 3 min strong / 2 min easy','Foundation','run'),
(1,'2026-08-19','Wed','Easy + strides','8 km','Easy + 6 × 20 sec relaxed strides','Foundation','run'),
(1,'2026-08-20','Thu','Rest','—','Full rest','Foundation','rest'),
(1,'2026-08-21','Fri','Rest','—','Full rest','Foundation','rest'),
(1,'2026-08-22','Sat','Steady','8 km','Comfortably steady','Foundation','run'),
(1,'2026-08-23','Sun','Long run','18 km','Easy; last 4 km steady','Foundation','run'),
(2,'2026-08-24','Mon','Easy aerobic','8 km','Easy','Aerobic build','run'),
(2,'2026-08-25','Tue','Threshold','11 km','3 × 10 min controlled threshold / 3 min easy','Aerobic build','run'),
(2,'2026-08-26','Wed','Easy + strides','8 km','Easy + 6 × 20 sec strides','Aerobic build','run'),
(2,'2026-08-27','Thu','Rest','—','Full rest','Aerobic build','rest'),
(2,'2026-08-28','Fri','Rest','—','Full rest','Aerobic build','rest'),
(2,'2026-08-29','Sat','Steady','9 km','Steady, relaxed','Aerobic build','run'),
(2,'2026-08-30','Sun','Long run','20 km','Easy, even effort','Aerobic build','run'),
(3,'2026-08-31','Mon','Easy aerobic','8 km','Easy','Strength & rhythm','run'),
(3,'2026-09-01','Tue','Hills','11 km','10 × 60 sec uphill, controlled hard; jog down','Strength & rhythm','run'),
(3,'2026-09-02','Wed','Easy','8 km','Easy','Strength & rhythm','run'),
(3,'2026-09-03','Thu','Rest','—','Full rest','Strength & rhythm','rest'),
(3,'2026-09-04','Fri','Rest','—','Full rest','Strength & rhythm','rest'),
(3,'2026-09-05','Sat','Progression','10 km','Easy → steady over final 4 km','Strength & rhythm','run'),
(3,'2026-09-06','Sun','Long run','22 km','Easy; final 5 km steady','Strength & rhythm','run'),
(4,'2026-09-07','Mon','Easy','7 km','Very comfortable','Recovery / absorb','run'),
(4,'2026-09-08','Tue','Fartlek','9 km','8 × 2 min strong / 2 min easy','Recovery / absorb','run'),
(4,'2026-09-09','Wed','Easy + strides','7 km','Easy + 6 strides','Recovery / absorb','run'),
(4,'2026-09-10','Thu','Rest','—','Full rest','Recovery / absorb','rest'),
(4,'2026-09-11','Fri','Rest','—','Full rest','Recovery / absorb','rest'),
(4,'2026-09-12','Sat','Easy','8 km','Relaxed','Recovery / absorb','run'),
(4,'2026-09-13','Sun','Long run','18 km','Easy','Recovery / absorb','run'),
(5,'2026-09-14','Mon','Easy','8 km','Easy','Marathon-specific build','run'),
(5,'2026-09-15','Tue','Marathon rhythm','12 km','3 × 3 km controlled marathon effort / 1 km easy','Marathon-specific build','run'),
(5,'2026-09-16','Wed','Easy + strides','8 km','Easy + strides','Marathon-specific build','run'),
(5,'2026-09-17','Thu','Rest','—','Full rest','Marathon-specific build','rest'),
(5,'2026-09-18','Fri','Rest','—','Full rest','Marathon-specific build','rest'),
(5,'2026-09-19','Sat','Steady','10 km','Steady','Marathon-specific build','run'),
(5,'2026-09-20','Sun','Long run','24 km','Last 8 km controlled / marathon effort','Marathon-specific build','run'),
(6,'2026-09-21','Mon','Easy','8 km','Easy','Threshold strength','run'),
(6,'2026-09-22','Tue','Threshold','12 km','4 × 2 km threshold / 2 min jog','Threshold strength','run'),
(6,'2026-09-23','Wed','Easy','8 km','Easy','Threshold strength','run'),
(6,'2026-09-24','Thu','Rest','—','Full rest','Threshold strength','rest'),
(6,'2026-09-25','Fri','Rest','—','Full rest','Threshold strength','rest'),
(6,'2026-09-26','Sat','Easy + strides','8 km','Easy + 6 strides','Threshold strength','run'),
(6,'2026-09-27','Sun','Long run','26 km','Easy first 18 km; strong final 8 km','Threshold strength','run'),
(7,'2026-09-28','Mon','Easy','7 km','Easy','Cutback','run'),
(7,'2026-09-29','Tue','Fartlek','10 km','10 × 2 min strong / 90 sec easy','Cutback','run'),
(7,'2026-09-30','Wed','Easy','7 km','Easy','Cutback','run'),
(7,'2026-10-01','Thu','Rest','—','Full rest','Cutback','rest'),
(7,'2026-10-02','Fri','Rest','—','Full rest','Cutback','rest'),
(7,'2026-10-03','Sat','Steady','8 km','Controlled','Cutback','run'),
(7,'2026-10-04','Sun','Long run','20 km','Easy','Cutback','run'),
(8,'2026-10-05','Mon','Easy','8 km','Easy','Peak specific','run'),
(8,'2026-10-06','Tue','Marathon-specific','14 km','2 × 5 km marathon effort / 1 km easy','Peak specific','run'),
(8,'2026-10-07','Wed','Easy + strides','8 km','Easy + strides','Peak specific','run'),
(8,'2026-10-08','Thu','Rest','—','Full rest','Peak specific','rest'),
(8,'2026-10-09','Fri','Rest','—','Full rest','Peak specific','rest'),
(8,'2026-10-10','Sat','Easy','8 km','Relaxed','Peak specific','run'),
(8,'2026-10-11','Sun','Long run','28 km','Progressive: easy → steady; finish controlled','Peak specific','run'),
(9,'2026-10-12','Mon','Easy','8 km','Easy','Peak / confidence','run'),
(9,'2026-10-13','Tue','Threshold + rhythm','12 km','5 × 2 km threshold / 2 min jog','Peak / confidence','run'),
(9,'2026-10-14','Wed','Easy','8 km','Easy','Peak / confidence','run'),
(9,'2026-10-15','Thu','Rest','—','Full rest','Peak / confidence','rest'),
(9,'2026-10-16','Fri','Rest','—','Full rest','Peak / confidence','rest'),
(9,'2026-10-17','Sat','Steady','9 km','Steady','Peak / confidence','run'),
(9,'2026-10-18','Sun','Long run','24 km','6 km easy + 12 km marathon effort + 6 km easy','Peak / confidence','run'),
(10,'2026-10-19','Mon','Easy','7 km','Easy','Taper begins','run'),
(10,'2026-10-20','Tue','Quality','10 km','5 × 1 km threshold / 2 min jog','Taper begins','run'),
(10,'2026-10-21','Wed','Easy + strides','7 km','Easy + 5 strides','Taper begins','run'),
(10,'2026-10-22','Thu','Rest','—','Full rest','Taper begins','rest'),
(10,'2026-10-23','Fri','Rest','—','Full rest','Taper begins','rest'),
(10,'2026-10-24','Sat','Steady','8 km','Comfortable','Taper begins','run'),
(10,'2026-10-25','Sun','Long run','18 km','Easy; final 5 km steady','Taper begins','run'),
(11,'2026-10-26','Mon','Easy','6 km','Easy','Taper','run'),
(11,'2026-10-27','Tue','Marathon rhythm','9 km','3 × 2 km marathon effort / 2 min easy','Taper','run'),
(11,'2026-10-28','Wed','Easy + strides','6 km','Easy + 4 strides','Taper','run'),
(11,'2026-10-29','Thu','Rest','—','Full rest','Taper','rest'),
(11,'2026-10-30','Fri','Rest','—','Full rest','Taper','rest'),
(11,'2026-10-31','Sat','Easy','6 km','Very relaxed','Taper','run'),
(11,'2026-11-01','Sun','Long run','12 km','Easy','Taper','run'),
(12,'2026-11-02','Mon','Easy','5 km','Easy','Race week','run'),
(12,'2026-11-03','Tue','Sharpen','7 km','3 × 1 km marathon rhythm / 2 min easy','Race week','run'),
(12,'2026-11-04','Wed','Easy + strides','5 km','Easy + 4 relaxed strides','Race week','run'),
(12,'2026-11-05','Thu','Rest','—','Full rest','Race week','rest'),
(12,'2026-11-06','Fri','Rest','—','Full rest','Race week','rest'),
(12,'2026-11-07','Sat','Shakeout','3 km','Very easy + 3 short strides','Race week','run'),
(12,'2026-11-08','Sun','RACE','42.2 km','French Riviera Marathon Nice–Cannes','Race week','race');
