/**
 * POST /api/chat — trợ lý huấn luyện viên AI.
 *
 * Luồng: xác thực phiên → hạn mức theo người dùng → đọc body (giới hạn) → Zod → kiểm tra planData
 *        → cấu hình AI → dựng system prompt từ planData ĐÃ LÀM SẠCH → gọi nhà cung cấp AI → trả lời.
 * - Bắt buộc đăng nhập: không biến route này thành proxy miễn phí tới API AI của bạn.
 * - Không lưu tin nhắn vào DB và không log nội dung tin nhắn / hồ sơ sức khỏe / khóa API.
 * - Khóa AI chỉ được đọc trong lib/ai/provider.ts (server-only).
 */
import { NextResponse } from 'next/server';
import { HttpError, authenticateRequest, readJsonBody, respondError } from '@/lib/apiHelpers';
import { chatLimiters } from '@/lib/chatLimits';
import { normalizeConversation, parseChatRequest } from '@/lib/chatSchema';
import { buildCoachSystemPrompt } from '@/lib/coachPrompt';
import { parseExpertPlan } from '@/lib/planGuard';
import { AiConfigError, AiProviderError, generateReply, resolveAiConfig, type AiConfig } from '@/lib/ai/provider';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 80_000; // 12.000 ký tự hội thoại (tối đa ~4 byte/ký tự) + planData
const AI_TIMEOUT_MS = 55_000;

function mapAiError(e: unknown): unknown {
  if (!(e instanceof AiProviderError)) return e;
  const hint = `${e.kind}${e.devHint ? ` — ${e.devHint}` : ''}`;
  switch (e.kind) {
    case 'rate_limited':
      return new HttpError(429, 'Trợ lý AI đang quá tải. Vui lòng thử lại sau ít phút.', 'ai_rate_limited', hint, undefined, { 'Retry-After': '30' });
    case 'auth':
      return new HttpError(500, 'Trợ lý AI chưa được cấu hình đúng trên máy chủ.', 'ai_bad_key', hint);
    case 'bad_request':
      return new HttpError(502, 'Trợ lý AI không xử lý được yêu cầu này.', 'ai_bad_request', hint);
    case 'blocked':
      return new HttpError(422, 'Mình không thể trả lời nội dung này. Hãy thử diễn đạt khác hoặc hỏi về tập luyện và dinh dưỡng.', 'ai_blocked', hint);
    case 'timeout':
      return new HttpError(504, 'Trợ lý AI phản hồi quá chậm, vui lòng thử lại.', 'ai_timeout', hint);
    case 'empty':
      return new HttpError(502, 'Trợ lý AI chưa tạo được câu trả lời, vui lòng thử lại.', 'ai_empty', hint);
    default:
      return new HttpError(503, 'Không kết nối được trợ lý AI, vui lòng thử lại.', 'ai_unavailable', hint);
  }
}

export async function POST(request: Request) {
  const requestId = crypto.randomUUID().slice(0, 8);
  try {
    const userId = await authenticateRequest('Bạn cần đăng nhập để dùng trợ lý AI.');

    const limit = chatLimiters.check(userId);
    if (!limit.ok) {
      throw new HttpError(
        429,
        limit.scope === 'day'
          ? 'Bạn đã dùng hết lượt hỏi trợ lý trong hôm nay. Hãy quay lại vào ngày mai.'
          : 'Bạn gửi tin nhắn quá nhanh. Hãy đợi một chút rồi thử lại.',
        'rate_limited',
        `scope=${limit.scope}, retry sau ${limit.retryAfterSec}s`,
        undefined,
        { 'Retry-After': String(limit.retryAfterSec) },
      );
    }

    const parsed = parseChatRequest(await readJsonBody(request, MAX_BODY_BYTES));
    if (!parsed.ok) throw new HttpError(400, 'Dữ liệu không hợp lệ.', 'validation', undefined, parsed.issues);

    const plan = parseExpertPlan(parsed.planData);
    if (!plan) {
      throw new HttpError(400, 'Dữ liệu phác đồ không hợp lệ hoặc đã cũ. Hãy tải lại trang.', 'bad_plan_data', undefined, [
        { field: 'planData', message: 'Không đúng định dạng phác đồ hiện tại' },
      ]);
    }

    let config: AiConfig;
    try {
      config = resolveAiConfig();
    } catch (e) {
      if (e instanceof AiConfigError) {
        throw new HttpError(503, 'Trợ lý AI chưa được cấu hình trên máy chủ.', 'ai_not_configured', e.message);
      }
      throw e;
    }

    const system = buildCoachSystemPrompt(plan);
    const messages = normalizeConversation(parsed.messages);

    let reply: string;
    try {
      reply = await generateReply({ config, system, messages, signal: AbortSignal.timeout(AI_TIMEOUT_MS) });
    } catch (e) {
      throw mapAiError(e);
    }

    return NextResponse.json({ reply, requestId });
  } catch (e) {
    return respondError(e, requestId, 'api/chat');
  }
}
