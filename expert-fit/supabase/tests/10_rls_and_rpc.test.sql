\set ON_ERROR_STOP off
truncate public.expert_plans, public.user_profiles;
delete from auth.users;
insert into auth.users values ('aaaaaaaa-0000-0000-0000-000000000001'), ('bbbbbbbb-0000-0000-0000-000000000002');

create or replace function pg_temp.pass(label text, ok boolean) returns void language plpgsql as
$$ begin raise notice '% %', case when ok then 'PASS' else 'FAIL' end, label; end $$;

-- chạy câu lệnh với vai trò + user, trả về true nếu LỖI (và in thông báo lỗi)
create or replace function pg_temp.errs(role_name text, uid text, stmt text) returns text language plpgsql as
$$ begin
  perform set_config('request.jwt.claim.sub', coalesce(uid,''), true);
  execute format('set local role %I', role_name);
  begin
    execute stmt;
    reset role; return null;
  exception when others then
    reset role; return sqlerrm;
  end;
end $$;

create or replace function pg_temp.count_as(role_name text, uid text, tbl text) returns int language plpgsql as
$$ declare n int; begin
  perform set_config('request.jwt.claim.sub', coalesce(uid,''), true);
  execute format('set local role %I', role_name);
  execute format('select count(*) from %s', tbl) into n;
  reset role; return n;
end $$;

\set A '''aaaaaaaa-0000-0000-0000-000000000001'''
\set B '''bbbbbbbb-0000-0000-0000-000000000002'''
\set PROFILE '''{"age":30,"sex":"male","weight_kg":80,"height_cm":180,"goal":"bulk","sessions_per_week":4,"activity_level":"light","experience":"beginner","confidence_score":99,"consent":true,"screening":true}'''
\set PLAN '''{"version":3,"inputs":{},"energy":{},"protein":{},"training":{}}'''

-- 1. service_role ghi hợp lệ
select pg_temp.pass('service_role gọi create_expert_plan thành công',
  pg_temp.errs('service_role', null, format('select public.create_expert_plan(%L, %L::jsonb, %L::jsonb)', :A, :PROFILE, :PLAN)) is null);
select pg_temp.errs('service_role', null,
  format('select public.create_expert_plan(%L, %L::jsonb, %L::jsonb, %L::text[])', :A, :PROFILE, :PLAN, '{mon,tue,thu,sat}'));
select pg_temp.pass('ngày tập được lưu theo hồ sơ',
  (select training_days = array['mon','tue','thu','sat']::text[] from public.user_profiles where user_id = :A));
select pg_temp.pass('số ngày tập không khớp số buổi bị chặn',
  pg_temp.errs('service_role', null,
    format('select public.create_expert_plan(%L, %L::jsonb, %L::jsonb, %L::text[])', :A, :PROFILE, :PLAN, '{mon,tue}')) ilike '%training_days_invalid%');
select pg_temp.pass('ngày tập trùng bị chặn',
  pg_temp.errs('service_role', null,
    format('select public.create_expert_plan(%L, %L::jsonb, %L::jsonb, %L::text[])', :A, :PROFILE, :PLAN, '{mon,tue,tue,thu}')) ilike '%training_days_invalid%');

-- 2. RLS: A thấy dữ liệu của mình, B không thấy của A
select pg_temp.pass('A thấy đúng 1 phác đồ của mình', pg_temp.count_as('authenticated', :A, 'public.expert_plans') = 1);
select pg_temp.pass('B KHÔNG thấy phác đồ của A (RLS)', pg_temp.count_as('authenticated', :B, 'public.expert_plans') = 0);
select pg_temp.pass('B KHÔNG thấy hồ sơ của A (RLS)', pg_temp.count_as('authenticated', :B, 'public.user_profiles') = 0);

-- 3. client không ghi trực tiếp được
select pg_temp.pass('authenticated INSERT thẳng vào expert_plans bị chặn',
  pg_temp.errs('authenticated', :A, format('insert into public.expert_plans(user_id, plan) values (%L, %L::jsonb)', :A, :PLAN)) ilike '%permission denied%');
select pg_temp.pass('authenticated UPDATE user_profiles bị chặn',
  pg_temp.errs('authenticated', :A, 'update public.user_profiles set age = 99') ilike '%permission denied%');
select pg_temp.pass('authenticated INSERT thẳng vào user_profiles bị chặn',
  pg_temp.errs('authenticated', :A, format('insert into public.user_profiles(user_id,age,weight_kg,height_cm,goal,sessions_per_week) values (%L,30,70,170,%L,3)', :B, 'cut')) ilike '%permission denied%');

-- 4. client không gọi được RPC ghi
select pg_temp.pass('authenticated KHÔNG gọi được create_expert_plan',
  pg_temp.errs('authenticated', :A, format('select public.create_expert_plan(%L, %L::jsonb, %L::jsonb)', :A, :PROFILE, :PLAN)) ilike '%permission denied%');
select pg_temp.pass('anon KHÔNG đọc được expert_plans',
  pg_temp.errs('anon', null, 'select * from public.expert_plans') ilike '%permission denied%');

-- 5. consent / screening bắt buộc
select pg_temp.pass('thiếu consent ⇒ lỗi consent_required',
  pg_temp.errs('service_role', null, format('select public.create_expert_plan(%L, (%L::jsonb || ''{"consent":false}''::jsonb), %L::jsonb)', :A, :PROFILE, :PLAN)) ilike '%consent_required%');
select pg_temp.pass('thiếu screening ⇒ lỗi screening_required',
  pg_temp.errs('service_role', null, format('select public.create_expert_plan(%L, (%L::jsonb || ''{"screening":false}''::jsonb), %L::jsonb)', :A, :PROFILE, :PLAN)) ilike '%screening_required%');

-- 6. ràng buộc dữ liệu
select pg_temp.pass('plan sai version (2) bị CHECK chặn',
  pg_temp.errs('service_role', null, format('select public.create_expert_plan(%L, %L::jsonb, %L::jsonb)', :A, :PROFILE, '{"version":2,"inputs":{},"energy":{},"protein":{},"training":{}}')) ilike '%expert_plans_plan_shape%');
select pg_temp.pass('plan thiếu khóa bị CHECK chặn',
  pg_temp.errs('service_role', null, format('select public.create_expert_plan(%L, %L::jsonb, %L::jsonb)', :A, :PROFILE, '{"version":3}')) ilike '%expert_plans_plan_shape%');
select pg_temp.pass('tuổi 17 bị chặn (≥18)',
  pg_temp.errs('service_role', null, format('select public.create_expert_plan(%L, (%L::jsonb || ''{"age":17}''::jsonb), %L::jsonb)', :A, :PROFILE, :PLAN)) ilike '%user_profiles_age_check%');

-- 7. nguyên tử: hồ sơ hợp lệ nhưng plan hỏng ⇒ KHÔNG lưu gì (cập nhật tuổi 44 phải bị hoàn tác)
select pg_temp.errs('service_role', null, format('select public.create_expert_plan(%L, (%L::jsonb || ''{"age":44}''::jsonb), %L::jsonb)', :A, :PROFILE, '{"version":3}'));
select pg_temp.pass('giao dịch nguyên tử: hồ sơ KHÔNG bị cập nhật khi plan lỗi',
  (select age from public.user_profiles where user_id = :A) = 30);

-- Atomic thật sự: hồ sơ hợp lệ ĐÃ được ghi (age 44), rồi plan vượt giới hạn kích thước làm INSERT thất bại
-- ⇒ toàn bộ phải hoàn tác, age vẫn là 30.
select pg_temp.pass('plan vượt 32KB bị chặn',
  pg_temp.errs('service_role', null,
    format('select public.create_expert_plan(%L, (%L::jsonb || ''{"age":44}''::jsonb), jsonb_build_object(''version'',3,''inputs'',jsonb_build_object(''pad'', repeat(''x'', 40000)),''energy'',''{}''::jsonb,''protein'',''{}''::jsonb,''training'',''{}''::jsonb))', :A, :PROFILE))
    ilike '%expert_plans_plan_shape%');
select pg_temp.pass('giao dịch nguyên tử (thật): hồ sơ đã ghi bị HOÀN TÁC khi bước ghi plan thất bại',
  (select age from public.user_profiles where user_id = :A) = 30);

-- 8. giữ tối đa 20 phác đồ
do $$ begin for i in 1..25 loop
  perform public.create_expert_plan('aaaaaaaa-0000-0000-0000-000000000001',
    '{"age":30,"sex":"male","weight_kg":80,"height_cm":180,"goal":"bulk","sessions_per_week":4,"activity_level":"light","experience":"beginner","confidence_score":99,"consent":true,"screening":true}'::jsonb,
    jsonb_build_object('version', 3, 'inputs', jsonb_build_object('i', i), 'energy', '{}'::jsonb, 'protein', '{}'::jsonb, 'training', '{}'::jsonb));
end loop; end $$;
select pg_temp.pass('chỉ giữ 20 phác đồ gần nhất (sau 26 lần ghi)', (select count(*) from public.expert_plans where user_id = :A) = 20);

-- 9. delete_my_data: chỉ xóa dữ liệu của chính mình, nguyên tử
insert into public.nutrition_consents (user_id, consent_version) values (:A, 'nutrition-log-v1');
insert into public.meal_logs
  (user_id, food_id, food_name, portion_g, meal_type, logged_on, kcal, protein_g, carbs_g, fat_g)
values (:A, 'rice-white-cooked', 'Cơm trắng', 150, 'lunch', current_date, 195, 4, 42.3, 0.4);
select pg_temp.errs('authenticated', :B, 'select public.delete_my_data()');
select pg_temp.pass('B gọi delete_my_data KHÔNG xóa dữ liệu của A', (select count(*) from public.expert_plans where user_id = :A) = 20);
select pg_temp.errs('authenticated', :A, 'select public.delete_my_data()');
select pg_temp.pass('A gọi delete_my_data ⇒ xóa sạch phác đồ và hồ sơ của A',
  (select count(*) from public.expert_plans) = 0
  and (select count(*) from public.user_profiles) = 0
  and (select count(*) from public.meal_logs) = 0
  and (select count(*) from public.nutrition_consents) = 0);
select pg_temp.pass('anon KHÔNG gọi được delete_my_data',
  pg_temp.errs('anon', null, 'select public.delete_my_data()') ilike '%permission denied%');
select pg_temp.pass('chưa đăng nhập (uid null) ⇒ delete_my_data báo not_authenticated',
  pg_temp.errs('authenticated', null, 'select public.delete_my_data()') ilike '%not_authenticated%');
