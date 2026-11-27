# Kiểm thử SQL (RLS, quyền, RPC, giao dịch, chống trùng)

Chạy trên Postgres cục bộ (không phải Supabase thật). `00_supabase_stubs.sql` mô phỏng tối thiểu các role
`anon/authenticated/service_role`, `auth.users`, `auth.uid()` và publication realtime.

```bash
createdb expert_fit_test
psql -d expert_fit_test -f supabase/tests/00_supabase_stubs.sql
psql -d expert_fit_test -f supabase/schema.sql            # chạy 2 lần để thử tính idempotent
for f in 10_rls_and_rpc 20_rls_audit 30_idempotency; do
  psql -q -d expert_fit_test -f supabase/tests/$f.test.sql 2>&1 | grep -E "PASS|FAIL"
done
```
Kỳ vọng: toàn bộ là `PASS` (22 + 12 + 3 = 37 kiểm tra), không có `FAIL`.

- `10_rls_and_rpc`: cách ly dữ liệu giữa 2 người dùng, quyền ghi chỉ qua service_role, consent/screening bắt buộc,
  ràng buộc dữ liệu, giao dịch nguyên tử (hoàn tác khi bước ghi plan thất bại), giữ tối đa 20 phác đồ, xóa dữ liệu.
- `20_rls_audit`: tự động rà MỌI bảng trong schema public: bật + FORCE RLS, mọi policy ràng buộc `auth.uid() = user_id`
  (UPDATE có cả USING lẫn WITH CHECK), không policy `true`, anon không có quyền, khóa ngoại cascade.
- `30_idempotency`: gửi trùng hồ sơ trong 10 giây không tạo bản ghi thứ hai.

Kết quả này chưa thay thế việc thử trên dự án Supabase thật.
