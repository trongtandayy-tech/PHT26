# Expert Fit

## Cấu trúc thư mục
```
expert-fit/
├─ app/
│  ├─ layout.tsx
│  ├─ api/plan/route.ts       (ĐƯỜNG GHI DUY NHẤT: server tự tính phác đồ rồi lưu)
│  ├─ api/chat/route.ts       (trợ lý PT AI)
│  ├─ api/auth/send-otp/route.ts, verify-otp/route.ts (OTP đăng ký qua Gmail SMTP)
│  ├─ api/auth/send-recovery-otp/route.ts (OTP khôi phục qua Gmail SMTP)
│  ├─ auth/callback/route.ts  (xử lý link xác nhận email)
│  ├─ login/page.tsx
│  ├─ forgot-password/page.tsx, reset-password/page.tsx
│  ├─ onboarding/page.tsx
│  ├─ dashboard/page.tsx
│  └─ privacy/page.tsx        (BẢN NHÁP, cần luật sư rà soát)
├─ components/OnboardingWizard.tsx, ExpertDashboard.tsx, ExerciseLibrary.tsx, CoachChatbot.tsx
├─ lib/expertCalculator.ts, planSchema.ts (Zod), planGuard.ts, supabaseClient.ts, supabaseAdmin.ts (server-only)
│  ├─ exerciseLibrary.ts (dữ liệu bài tập), exerciseMedia.ts (URL video của BẠN)
│  ├─ coachPrompt.ts (system prompt PT AI), chatSchema.ts, chatLimits.ts, rateLimit.ts, apiHelpers.ts
│  └─ ai/provider.ts (gọi Gemini/OpenAI/OpenRouter, server-only)
├─ utils/exportUtils.ts
├─ middleware.ts              (Next 16: đổi tên thành proxy.ts)
├─ __tests__/calculator.test.ts, export.test.ts, api-plan.test.ts, security.test.ts, exercise.test.ts, OnboardingWizard.test.tsx, ExerciseLibrary.test.tsx
├─ vitest.config.ts
├─ public/fonts/              (Roboto đã kèm sẵn)
├─ supabase/schema.sql
├─ supabase/tests/            (test SQL cho RLS/RPC, xem supabase/tests/README.md)
└─ .env.local.example
```

## Chạy dự án (đã có sẵn package.json, không cần create-next-app)
Yêu cầu: Node.js 20 trở lên.
```bash
cd expert-fit
npm install
cp .env.local.example .env.local      # rồi mở .env.local và điền khóa Supabase
npm test                              # chạy thử các bài test (không cần Supabase)
npm run dev                           # mở http://localhost:3000/login
```
Trước khi đăng nhập được, bạn cần tạo dự án Supabase (supabase.com, miễn phí), rồi:
1. Chạy toàn bộ `supabase/schema.sql` trong Supabase SQL Editor (chạy lại nhiều lần được).
2. Lấy `Project URL`, `anon key`, `service_role key` ở Project Settings → API, dán vào `.env.local`.
   `SUPABASE_SERVICE_ROLE_KEY` chỉ dùng ở server, không thêm tiền tố `NEXT_PUBLIC_`, không đưa lên git.
3. Chạy `supabase/otp_verifications.sql` một lần trong Supabase SQL Editor.
4. Thêm `GMAIL_USER` và `GMAIL_APP_PASSWORD` vào `.env.local`. Dùng Google App Password; không dùng mật khẩu Gmail thường.
   Các giá trị này chỉ dùng ở API server, tuyệt đối không đặt tiền tố `NEXT_PUBLIC_` hoặc commit lên git.
5. Authentication → Providers → Email: bật **Confirm email** để tài khoản chưa nhập OTP không thể đăng nhập trước khi xác minh.
6. Authentication → URL Configuration: thêm `http://localhost:3001/auth/callback` vào Redirect URLs (dùng cho OAuth và luồng khôi phục mật khẩu).

Đăng ký gửi OTP trực tiếp bằng Nodemailer/Gmail, lưu hash OTP trong Supabase 5 phút, giới hạn gửi lại 1 lần/phút và tối đa 5 lần/24 giờ, đồng thời giới hạn 5 lần nhập sai. Mã được xóa khỏi bản ghi sau khi sử dụng. Quên mật khẩu tạo OTP khôi phục qua Supabase Auth Admin rồi gửi qua Nodemailer/Gmail; không cần thêm bảng hay thay đổi schema cho luồng khôi phục.

Nếu dự án đã có dữ liệu và trang dinh dưỡng báo schema chưa cập nhật, chỉ chạy
`supabase/nutrition_journal_migration.sql` trong Supabase → SQL Editor. Migration này chỉ tạo/cập nhật
các bảng nhật ký dinh dưỡng và chính sách truy cập; không xóa dữ liệu hồ sơ hiện có.

Phiên bản đã ghim đúng như khi kiểm thử (build và test đều qua). Đặc biệt giữ `typescript` ở bản 5.x.

## Trợ lý huấn luyện viên AI (khung chat nổi)
Nút chat vàng ở góc dưới bên phải trang phác đồ. Thêm khóa của một nhà cung cấp vào `.env.local` (chỉ dùng ở server):
```
GEMINI_API_KEY=...        # lấy ở aistudio.google.com
# hoặc
OPENAI_API_KEY=...        # lấy ở platform.openai.com
# hoặc
OPENROUTER_API_KEY=...    # lấy ở openrouter.ai/settings/keys
```
- Để dùng model miễn phí qua OpenRouter, đặt `AI_PROVIDER=openrouter`; ứng dụng cố định router `openrouter/free` và không cho ghi đè model sang model trả phí.
- Nếu không đặt `AI_PROVIDER`, hệ thống ưu tiên Gemini, sau đó OpenAI rồi OpenRouter. Hãy đặt rõ `AI_PROVIDER` để chọn đúng nhà cung cấp khi có nhiều khóa.
- Tên model đổi thường xuyên nên cấu hình được: `GEMINI_MODEL` (mặc định `gemini-3.5-flash`), `OPENAI_MODEL`
  (mặc định `gpt-4.1-mini`). Nếu báo lỗi `ai_bad_request`, hãy kiểm tra tên model còn dùng được trong tài khoản của bạn.
- OpenRouter Free không tính phí suy luận cho các model miễn phí, nhưng model được chọn tự động, hạn mức/độ sẵn sàng thay đổi và có thể chậm hoặc bị giới hạn. Chỉ phù hợp thử nghiệm; không đảm bảo chất lượng hay độ chính xác của tư vấn sức khỏe.
- Bắt buộc đăng nhập; mỗi người dùng tối đa 8 tin/phút và 80 tin/ngày (bộ đếm nằm trong RAM của từng instance;
  chạy nhiều instance/serverless thì cần kho chung như Redis/Upstash để giới hạn chính xác).
- Cuộc trò chuyện KHÔNG được lưu vào DB và không bị ghi log. Thông số phác đồ + tin nhắn được gửi tới nhà cung cấp AI
  bên thứ ba; với OpenRouter Free, nhà cung cấp mô hình cuối cùng có thể thay đổi. Khung chat yêu cầu người dùng đồng ý trước
  và trang `/privacy` mô tả việc chia sẻ này.
- Phác đồ do client gửi lên chỉ được dùng dưới dạng số và nhãn chuẩn hóa; mọi chuỗi tự do bị loại khỏi prompt.

## Gắn video cho thư viện bài tập
Mở `lib/exerciseMedia.ts`, bỏ dấu `//` ở dòng ví dụ và dán URL của bạn theo `id` bài tập
(danh sách `id` nằm trong `EXERCISES` ở `lib/exerciseLibrary.ts`, ví dụ `bench-press`, `back-squat`, `lat-pulldown`):
```ts
export const EXERCISE_MEDIA = {
  'bench-press': 'https://www.youtube.com/watch?v=XXXXXXXXXXX',
  'back-squat': 'https://youtu.be/XXXXXXXXXXX',
  'lat-pulldown': 'https://vimeo.com/123456789',
  'leg-press': 'https://cdn.example.com/videos/leg-press.mp4',
};
```
Chỉ nhận YouTube, Vimeo và file `.mp4/.webm/.ogg` qua `https`. URL khác bị từ chối để iframe không nhúng được
nội dung tùy ý (muốn cho phép thêm host, sửa `lib/exerciseMedia.ts`). Component cũng nhận prop `media` nếu bạn muốn
lấy URL từ cơ sở dữ liệu.

## Mô hình ghi dữ liệu (quan trọng)
Client chỉ được ĐỌC và XÓA dữ liệu của chính mình. Mọi thao tác GHI đi qua `POST /api/plan`: server xác thực
bằng cookie phiên, tự tính lại phác đồ (client không gửi con số nào), rồi gọi RPC `create_expert_plan` bằng
service_role (client admin nằm trong `lib/supabaseAdmin.ts`, có `import 'server-only'` nên build sẽ lỗi nếu lọt vào
client). Quyền insert/update của role `authenticated` đã bị thu hồi trong `schema.sql`. Payload được kiểm tra bằng Zod
(`lib/planSchema.ts`); RPC dùng khóa advisory + chống trùng 10 giây nên bấm đúp hay mở 2 tab đều không tạo bản ghi trùng.

**Khi cập nhật bản mới, hãy chạy lại toàn bộ `supabase/schema.sql`** trong SQL Editor (hàm `create_expert_plan` đã đổi),
rồi `npm install` (thêm `zod`, `server-only`).

Ghi chú phiên bản: dự án được kiểm thử với Next.js 15.5 (App Router). Next 14 chưa được thử.

## Việc cần người thật làm trước khi phát hành
- Chuyên gia dinh dưỡng/HLV rà soát các hằng số ghi ở đầu `lib/expertCalculator.ts`.
- Luật sư rà soát `app/privacy/page.tsx` (Nghị định 13/2023) và điền thông tin liên hệ.
