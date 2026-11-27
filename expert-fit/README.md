# Expert Fit

## Cấu trúc thư mục
```
expert-fit/
├─ app/
│  ├─ layout.tsx
│  ├─ api/plan/route.ts       (ĐƯỜNG GHI DUY NHẤT: server tự tính phác đồ rồi lưu)
│  ├─ api/chat/route.ts       (trợ lý PT AI)
│  ├─ auth/callback/route.ts  (xử lý link xác nhận email)
│  ├─ login/page.tsx
│  ├─ onboarding/page.tsx
│  ├─ dashboard/page.tsx
│  └─ privacy/page.tsx        (BẢN NHÁP, cần luật sư rà soát)
├─ components/OnboardingWizard.tsx, ExpertDashboard.tsx, ExerciseLibrary.tsx, CoachChatbot.tsx
├─ lib/expertCalculator.ts, planSchema.ts (Zod), planGuard.ts, supabaseClient.ts, supabaseAdmin.ts (server-only)
│  ├─ exerciseLibrary.ts (dữ liệu bài tập), exerciseMedia.ts (URL video của BẠN)
│  ├─ coachPrompt.ts (system prompt PT AI), chatSchema.ts, chatLimits.ts, rateLimit.ts, apiHelpers.ts
│  └─ ai/provider.ts (gọi Gemini/OpenAI, server-only)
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
3. Authentication → URL Configuration: thêm `http://localhost:3000/auth/callback` vào Redirect URLs.
4. Tùy chọn: Authentication → Providers → Email, tắt "Confirm email" khi thử nghiệm để đăng ký xong dùng được ngay.

Phiên bản đã ghim đúng như khi kiểm thử (build và test đều qua). Đặc biệt giữ `typescript` ở bản 5.x.

## Trợ lý huấn luyện viên AI (khung chat nổi)
Nút chat vàng ở góc dưới bên phải trang phác đồ. Thêm MỘT trong hai khóa vào `.env.local` (chỉ dùng ở server):
```
GEMINI_API_KEY=...        # lấy ở aistudio.google.com
# hoặc
OPENAI_API_KEY=...        # lấy ở platform.openai.com
```
- Không đặt `AI_PROVIDER` thì dùng khóa nào có (ưu tiên Gemini). Muốn ép chọn: `AI_PROVIDER=openai`.
- Tên model đổi thường xuyên nên cấu hình được: `GEMINI_MODEL` (mặc định `gemini-3.5-flash`), `OPENAI_MODEL`
  (mặc định `gpt-4.1-mini`). Nếu báo lỗi `ai_bad_request`, hãy kiểm tra tên model còn dùng được trong tài khoản của bạn.
- Bắt buộc đăng nhập; mỗi người dùng tối đa 8 tin/phút và 80 tin/ngày (bộ đếm nằm trong RAM của từng instance;
  chạy nhiều instance/serverless thì cần kho chung như Redis/Upstash để giới hạn chính xác).
- Cuộc trò chuyện KHÔNG được lưu vào DB và không bị ghi log. Thông số phác đồ + tin nhắn được gửi tới nhà cung cấp AI
  bên thứ ba, nên khung chat yêu cầu người dùng đồng ý một lần và trang `/privacy` đã có mục mô tả.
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
