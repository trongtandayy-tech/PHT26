-- Safe, repeatable migration for the nutrition journal on an existing project.
-- Creates only the nutrition tables and their access policies; it does not delete user data.

begin;

create extension if not exists "pgcrypto";

create table if not exists public.nutrition_consents (
  user_id         uuid primary key references auth.users (id) on delete cascade,
  consent_version text not null,
  consent_at      timestamptz not null default now()
);

create table if not exists public.meal_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  food_id    text not null check (length(food_id) between 1 and 80),
  food_name  text not null check (length(food_name) between 1 and 160),
  portion_g  numeric(7,1) not null check (portion_g > 0 and portion_g <= 2000),
  meal_type  text not null check (meal_type in ('breakfast','lunch','dinner','snack')),
  logged_on  date not null,
  kcal       numeric(8,1) not null check (kcal >= 0),
  protein_g  numeric(7,1) not null check (protein_g >= 0),
  carbs_g    numeric(7,1) not null check (carbs_g >= 0),
  fat_g      numeric(7,1) not null check (fat_g >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_meal_logs_user_date
  on public.meal_logs (user_id, logged_on desc, created_at desc);

alter table public.nutrition_consents enable row level security;
alter table public.nutrition_consents force row level security;
alter table public.meal_logs enable row level security;
alter table public.meal_logs force row level security;

revoke all on public.nutrition_consents from anon;
revoke all on public.meal_logs from anon;
grant select, delete on public.nutrition_consents to authenticated;
grant select, delete on public.meal_logs to authenticated;
revoke insert, update on public.nutrition_consents from authenticated;
revoke insert, update on public.meal_logs from authenticated;
grant all on public.nutrition_consents to service_role;
grant all on public.meal_logs to service_role;

drop policy if exists "nutrition_consents_select_own" on public.nutrition_consents;
drop policy if exists "nutrition_consents_delete_own" on public.nutrition_consents;
create policy "nutrition_consents_select_own" on public.nutrition_consents
  for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "nutrition_consents_delete_own" on public.nutrition_consents
  for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "meal_logs_select_own" on public.meal_logs;
drop policy if exists "meal_logs_delete_own" on public.meal_logs;
create policy "meal_logs_select_own" on public.meal_logs
  for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "meal_logs_delete_own" on public.meal_logs
  for delete to authenticated
  using ((select auth.uid()) = user_id);

notify pgrst, 'reload schema';

commit;
