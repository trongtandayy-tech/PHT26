-- =====================================================================
-- Expert Fit — Supabase schema + Row Level Security (multi-tenant)
-- Chạy toàn bộ file này trong Supabase SQL Editor.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- Hàm tự cập nhật updated_at
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. user_profiles: mỗi người dùng đúng 1 hồ sơ (PK = user_id)
-- ---------------------------------------------------------------------
create table if not exists public.user_profiles (
  user_id           uuid primary key references auth.users (id) on delete cascade,
  age               smallint     not null check (age between 18 and 100),
  sex               text         not null default 'male'
                                 check (sex in ('male', 'female')),
  weight_kg         numeric(5,1) not null check (weight_kg between 30 and 300),
  height_cm         numeric(5,1) not null check (height_cm between 120 and 250),
  goal              text         not null check (goal in ('bulk', 'cut', 'maintain')),
  sessions_per_week smallint     not null check (sessions_per_week between 1 and 7),
  training_days     text[]       not null default '{}',
  activity_level    text         not null default 'moderate'
                                 check (activity_level in ('sedentary','light','moderate','high','athlete')),
  experience        text         not null default 'beginner'
                                 check (experience in ('beginner','intermediate','advanced')),
  confidence_score  smallint     not null default 0 check (confidence_score between 0 and 100),
  consent_at        timestamptz,  -- thời điểm người dùng đồng ý xử lý dữ liệu sức khỏe
  screening_at      timestamptz,  -- thời điểm người dùng xác nhận sàng lọc sức khỏe
  created_at        timestamptz  not null default now(),
  updated_at        timestamptz  not null default now()
);

-- Nâng cấp từ bản cũ (an toàn khi chạy lại)
alter table public.user_profiles add column if not exists consent_at timestamptz;
alter table public.user_profiles add column if not exists screening_at timestamptz;
alter table public.user_profiles add column if not exists training_days text[] not null default '{}';
alter table public.user_profiles drop column if exists body_fat_pct;
alter table public.user_profiles drop constraint if exists user_profiles_age_check;
alter table public.user_profiles add constraint user_profiles_age_check check (age between 18 and 100);
alter table public.user_profiles drop constraint if exists user_profiles_training_days_check;
alter table public.user_profiles add constraint user_profiles_training_days_check check (
  cardinality(training_days) <= 6
  and training_days <@ array['mon','tue','wed','thu','fri','sat','sun']::text[]
);

drop trigger if exists trg_user_profiles_updated_at on public.user_profiles;
create trigger trg_user_profiles_updated_at
  before update on public.user_profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 2. expert_plans: lịch sử phác đồ (nhiều bản ghi / người dùng)
-- ---------------------------------------------------------------------
create table if not exists public.expert_plans (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  plan       jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_expert_plans_user_created
  on public.expert_plans (user_id, created_at desc);

-- ---------------------------------------------------------------------
-- 2a. meal_logs + nutrition_consents: nhật ký khẩu phần thuộc về từng tài khoản
-- ---------------------------------------------------------------------
create table if not exists public.nutrition_consents (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  consent_version text not null,
  consent_at     timestamptz not null default now()
);

create table if not exists public.meal_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  food_id     text not null check (length(food_id) between 1 and 80),
  food_name   text not null check (length(food_name) between 1 and 160),
  portion_g   numeric(7,1) not null check (portion_g > 0 and portion_g <= 2000),
  meal_type   text not null check (meal_type in ('breakfast','lunch','dinner','snack')),
  logged_on   date not null,
  kcal        numeric(8,1) not null check (kcal >= 0),
  protein_g   numeric(7,1) not null check (protein_g >= 0),
  carbs_g     numeric(7,1) not null check (carbs_g >= 0),
  fat_g       numeric(7,1) not null check (fat_g >= 0),
  created_at  timestamptz not null default now()
);

create index if not exists idx_meal_logs_user_date
  on public.meal_logs (user_id, logged_on desc, created_at desc);

-- RLS không kiểm tra nội dung JSON, nên chặn ở tầng DB: đúng hình dạng + giới hạn kích thước.
alter table public.expert_plans drop constraint if exists expert_plans_plan_shape;
alter table public.expert_plans add constraint expert_plans_plan_shape check (
  jsonb_typeof(plan) = 'object'
  and plan ?& array['version', 'inputs', 'energy', 'protein', 'training']
  and (plan ->> 'version') ~ '^[0-9]+$'
  and (plan ->> 'version')::int >= 3
  and pg_column_size(plan) < 32768
);

-- ---------------------------------------------------------------------
-- 3. Bật RLS (FORCE để áp dụng cả với table owner khi đi qua PostgREST)
-- ---------------------------------------------------------------------
alter table public.user_profiles enable row level security;
alter table public.user_profiles force  row level security;
alter table public.expert_plans  enable row level security;
alter table public.expert_plans  force  row level security;
alter table public.nutrition_consents enable row level security;
alter table public.nutrition_consents force  row level security;
alter table public.meal_logs enable row level security;
alter table public.meal_logs force  row level security;

-- Thu hồi quyền của anon; chỉ authenticated được thao tác (và vẫn bị RLS chặn)
revoke all on public.user_profiles from anon;
revoke all on public.expert_plans  from anon;
revoke all on public.nutrition_consents from anon;
revoke all on public.meal_logs from anon;
-- Client (authenticated) chỉ được ĐỌC và XÓA dữ liệu của chính mình.
-- Việc GHI phải đi qua các API server (/api/plan, /api/nutrition, dùng service_role) để quy tắc an toàn
-- không thể bị bỏ qua bằng devtools. Policy insert/update bên dưới vẫn giữ làm lớp phòng thủ phụ.
grant select, delete on public.user_profiles to authenticated;
grant select, delete on public.expert_plans  to authenticated;
grant select, delete on public.nutrition_consents to authenticated;
grant select, delete on public.meal_logs to authenticated;
revoke insert, update on public.user_profiles from authenticated;
revoke insert, update on public.expert_plans  from authenticated;
revoke insert, update on public.nutrition_consents from authenticated;
revoke insert, update on public.meal_logs from authenticated;

-- ---------------------------------------------------------------------
-- 4. Policies — tách riêng từng thao tác, cả USING (đọc/xác định hàng bị tác động)
--    lẫn WITH CHECK (ghi) đều ép auth.uid() = user_id để chống giả mạo ID.
--    (select auth.uid()) giúp Postgres cache kết quả, nhanh hơn auth.uid() trần.
-- ---------------------------------------------------------------------
drop policy if exists "user_profiles_select_own" on public.user_profiles;
drop policy if exists "user_profiles_insert_own" on public.user_profiles;
drop policy if exists "user_profiles_update_own" on public.user_profiles;
drop policy if exists "user_profiles_delete_own" on public.user_profiles;

create policy "user_profiles_select_own" on public.user_profiles
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "user_profiles_insert_own" on public.user_profiles
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "user_profiles_update_own" on public.user_profiles
  for update to authenticated
  using      ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "user_profiles_delete_own" on public.user_profiles
  for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "expert_plans_select_own" on public.expert_plans;
drop policy if exists "expert_plans_insert_own" on public.expert_plans;
drop policy if exists "expert_plans_update_own" on public.expert_plans;
drop policy if exists "expert_plans_delete_own" on public.expert_plans;

create policy "expert_plans_select_own" on public.expert_plans
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "expert_plans_insert_own" on public.expert_plans
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "expert_plans_update_own" on public.expert_plans
  for update to authenticated
  using      ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "expert_plans_delete_own" on public.expert_plans
  for delete to authenticated
  using ((select auth.uid()) = user_id);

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

-- ---------------------------------------------------------------------
-- 5. Realtime cho Dashboard (RLS vẫn được áp dụng trên kênh realtime)
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'expert_plans'
  ) then
    alter publication supabase_realtime add table public.expert_plans;
  end if;
end
$$;

-- ---------------------------------------------------------------------
-- 6. RPC ghi dữ liệu — CHỈ service_role gọi được (từ route /api/plan sau khi đã tự
--    tính phác đồ ở server). Một giao dịch: hoặc lưu cả hồ sơ lẫn phác đồ, hoặc không gì cả.
--    Giữ tối đa 20 phác đồ gần nhất mỗi người để bảng không phình vô hạn.
-- ---------------------------------------------------------------------
drop function if exists public.create_expert_plan(jsonb, jsonb);  -- bản cũ (client gọi được)
drop function if exists public.create_expert_plan(uuid, jsonb, jsonb);

create or replace function public.create_expert_plan(
  p_user_id uuid,
  p_profile jsonb,
  p_plan jsonb,
  p_training_days text[] default '{}'::text[]
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  new_id uuid;
  selected_days text[] := coalesce(p_training_days, '{}'::text[]);
begin
  if p_user_id is null then
    raise exception 'user_required' using errcode = '22023';
  end if;
  if coalesce((p_profile ->> 'consent')::boolean, false) is not true then
    raise exception 'consent_required' using errcode = '22023';
  end if;
  if coalesce((p_profile ->> 'screening')::boolean, false) is not true then
    raise exception 'screening_required' using errcode = '22023';
  end if;
  if cardinality(selected_days) > 0 and (
    cardinality(selected_days) <> least((p_profile ->> 'sessions_per_week')::int, 6)
    or cardinality(selected_days) <> (select count(distinct d) from unnest(selected_days) as days(d))
    or exists (
      select 1 from unnest(selected_days) as days(d)
      where d not in ('mon','tue','wed','thu','fri','sat','sun')
    )
  ) then
    raise exception 'training_days_invalid' using errcode = '22023';
  end if;

  -- Tuần tự hóa các lần ghi ĐỒNG THỜI của cùng một người dùng (chống race condition / double-submit).
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  -- Kiểm tra hình dạng plan TRƯỚC mọi thao tác ghi/chống trùng (cùng điều kiện với ràng buộc expert_plans_plan_shape)
  if jsonb_typeof(p_plan) is distinct from 'object'
     or not (p_plan ?& array['version', 'inputs', 'energy', 'protein', 'training'])
     or coalesce(p_plan ->> 'version', '') !~ '^[0-9]+$'
     or (p_plan ->> 'version')::int < 3 then
    raise exception 'plan sai hình dạng (expert_plans_plan_shape)' using errcode = '23514';
  end if;

  insert into public.user_profiles
    (user_id, age, sex, weight_kg, height_cm, goal, sessions_per_week,
     training_days, activity_level, experience, confidence_score, consent_at, screening_at)
  values
    (p_user_id,
     (p_profile ->> 'age')::smallint,
     p_profile ->> 'sex',
     (p_profile ->> 'weight_kg')::numeric,
     (p_profile ->> 'height_cm')::numeric,
     p_profile ->> 'goal',
     (p_profile ->> 'sessions_per_week')::smallint,
     selected_days,
     p_profile ->> 'activity_level',
     p_profile ->> 'experience',
     (p_profile ->> 'confidence_score')::smallint,
     now(),
     now())
  on conflict (user_id) do update set
    age = excluded.age,
    sex = excluded.sex,
    weight_kg = excluded.weight_kg,
    height_cm = excluded.height_cm,
    goal = excluded.goal,
    sessions_per_week = excluded.sessions_per_week,
    training_days = excluded.training_days,
    activity_level = excluded.activity_level,
    experience = excluded.experience,
    confidence_score = excluded.confidence_score,
    consent_at = excluded.consent_at,
    screening_at = excluded.screening_at;

  -- Idempotent: cùng hồ sơ gửi lại trong 10 giây ⇒ trả về phác đồ vừa tạo, KHÔNG tạo bản ghi trùng.
  select id into new_id
  from public.expert_plans
  where user_id = p_user_id
    and created_at > now() - interval '10 seconds'
    and (plan -> 'inputs') = (p_plan -> 'inputs')
  order by created_at desc
  limit 1;
  if new_id is not null then
    return new_id;
  end if;

  insert into public.expert_plans (user_id, plan)
  values (p_user_id, p_plan)
  returning id into new_id;

  delete from public.expert_plans
  where user_id = p_user_id
    and id not in (
      select id from public.expert_plans
      where user_id = p_user_id
      order by created_at desc
      limit 20
    );

  return new_id;
end;
$$;

revoke all on function public.create_expert_plan(uuid, jsonb, jsonb, text[]) from public, anon, authenticated;
grant execute on function public.create_expert_plan(uuid, jsonb, jsonb, text[]) to service_role;

-- ---------------------------------------------------------------------
-- 7. Xóa dữ liệu của chính mình — nguyên tử (một giao dịch), RLS vẫn áp dụng.
-- ---------------------------------------------------------------------
create or replace function public.delete_my_data()
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  delete from public.expert_plans  where user_id = uid;
  delete from public.meal_logs where user_id = uid;
  delete from public.nutrition_consents where user_id = uid;
  delete from public.user_profiles where user_id = uid;
end;
$$;

revoke all on function public.delete_my_data() from public, anon;
grant execute on function public.delete_my_data() to authenticated;
