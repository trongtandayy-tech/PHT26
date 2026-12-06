-- Kiểm tra tự động: MỌI bảng trong schema public đều bật RLS và mọi policy ràng buộc auth.uid() = user_id.
\set ON_ERROR_STOP off
create or replace function pg_temp.pass(label text, ok boolean) returns void language plpgsql as
$$ begin raise notice '% %', case when ok then 'PASS' else 'FAIL' end, label; end $$;

select pg_temp.pass('mọi bảng public bật RLS (không có bảng nào bị bỏ sót)',
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity) = 0);

select pg_temp.pass('mọi bảng public FORCE RLS',
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relforcerowsecurity) = 0);

select pg_temp.pass('mọi bảng public có ít nhất 1 policy',
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname)) = 0);

select pg_temp.pass('mọi policy chỉ áp dụng cho role authenticated (không có anon/public)',
  (select count(*) from pg_policies where schemaname = 'public' and roles <> '{authenticated}') = 0);

-- SELECT/DELETE phải có USING ràng buộc auth.uid() và user_id
select pg_temp.pass('policy SELECT/DELETE: USING (auth.uid() = user_id)',
  (select count(*) from pg_policies where schemaname = 'public' and cmd in ('SELECT','DELETE')
     and not (qual ilike '%auth.uid()%' and qual ilike '%user_id%')) = 0);

-- INSERT phải có WITH CHECK
select pg_temp.pass('policy INSERT: WITH CHECK (auth.uid() = user_id)',
  (select count(*) from pg_policies where schemaname = 'public' and cmd = 'INSERT'
     and not (with_check ilike '%auth.uid()%' and with_check ilike '%user_id%')) = 0);

-- UPDATE phải có CẢ USING và WITH CHECK (chặn đổi user_id sang người khác)
select pg_temp.pass('policy UPDATE: cả USING lẫn WITH CHECK đều ràng buộc auth.uid() = user_id',
  (select count(*) from pg_policies where schemaname = 'public' and cmd = 'UPDATE'
     and not (qual ilike '%auth.uid()%' and qual ilike '%user_id%'
          and with_check ilike '%auth.uid()%' and with_check ilike '%user_id%')) = 0);

select pg_temp.pass('không policy nào dùng điều kiện mở (true)',
  (select count(*) from pg_policies where schemaname = 'public'
     and (trim(coalesce(qual,'')) in ('true','(true)') or trim(coalesce(with_check,'')) in ('true','(true)'))) = 0);

-- Quyền bảng
select pg_temp.pass('anon KHÔNG có quyền nào trên các bảng cá nhân',
  not (has_table_privilege('anon','public.expert_plans','select,insert,update,delete')
    or has_table_privilege('anon','public.user_profiles','select,insert,update,delete')
    or has_table_privilege('anon','public.meal_logs','select,insert,update,delete')
    or has_table_privilege('anon','public.nutrition_consents','select,insert,update,delete')));
select pg_temp.pass('authenticated KHÔNG có quyền INSERT/UPDATE trực tiếp (chỉ ghi qua server)',
  not (has_table_privilege('authenticated','public.expert_plans','insert')
    or has_table_privilege('authenticated','public.expert_plans','update')
    or has_table_privilege('authenticated','public.user_profiles','insert')
    or has_table_privilege('authenticated','public.user_profiles','update')));
select pg_temp.pass('authenticated vẫn đọc và xóa được dữ liệu của chính mình',
  has_table_privilege('authenticated','public.expert_plans','select')
  and has_table_privilege('authenticated','public.expert_plans','delete')
  and has_table_privilege('authenticated','public.meal_logs','select')
  and has_table_privilege('authenticated','public.meal_logs','delete')
  and has_table_privilege('authenticated','public.nutrition_consents','select')
  and has_table_privilege('authenticated','public.nutrition_consents','delete'));

-- Khóa ngoại về auth.users với ON DELETE CASCADE
select pg_temp.pass('user_id là khóa ngoại tới auth.users(id) ON DELETE CASCADE ở cả bảng cá nhân',
  (select count(*) from pg_constraint c
    where c.contype = 'f' and c.confrelid = 'auth.users'::regclass and c.confdeltype = 'c'
      and c.conrelid in ('public.expert_plans'::regclass, 'public.user_profiles'::regclass,
                         'public.meal_logs'::regclass, 'public.nutrition_consents'::regclass)) = 4);
