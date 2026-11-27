-- Chống double-submit ở tầng DB: gửi lại cùng hồ sơ trong 10 giây không tạo bản ghi trùng.
\set ON_ERROR_STOP off
create or replace function pg_temp.pass(label text, ok boolean) returns void language plpgsql as
$$ begin raise notice '% %', case when ok then 'PASS' else 'FAIL' end, label; end $$;

truncate public.expert_plans, public.user_profiles;
delete from auth.users;
insert into auth.users values ('cccccccc-0000-0000-0000-000000000003');

\set U '''cccccccc-0000-0000-0000-000000000003'''
\set PROFILE '''{"age":30,"sex":"male","weight_kg":80,"height_cm":180,"goal":"bulk","sessions_per_week":4,"activity_level":"light","experience":"beginner","confidence_score":99,"consent":true,"screening":true}'''
\set PLAN_A '''{"version":3,"inputs":{"weightKg":80},"energy":{},"protein":{},"training":{}}'''
\set PLAN_B '''{"version":3,"inputs":{"weightKg":81},"energy":{},"protein":{},"training":{}}'''

select public.create_expert_plan(:U, :PROFILE::jsonb, :PLAN_A::jsonb) as first_id \gset
select public.create_expert_plan(:U, :PROFILE::jsonb, :PLAN_A::jsonb) as second_id \gset
select pg_temp.pass('gửi trùng liên tiếp ⇒ trả về CÙNG id', :'first_id' = :'second_id');
select pg_temp.pass('gửi trùng liên tiếp ⇒ chỉ có 1 bản ghi', (select count(*) from public.expert_plans) = 1);
select public.create_expert_plan(:U, :PROFILE::jsonb, :PLAN_B::jsonb);
select pg_temp.pass('hồ sơ KHÁC nhau ⇒ vẫn tạo bản ghi mới', (select count(*) from public.expert_plans) = 2);
