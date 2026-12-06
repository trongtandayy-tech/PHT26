/**
 * POST /api/plan — ĐƯỜNG GHI DUY NHẤT của phác đồ.
 *
 * Luồng: cấu hình → xác thực phiên → đọc body (giới hạn) → Zod → tính phác đồ Ở SERVER → RPC nguyên tử.
 * - Toàn bộ logic nằm trong MỘT try/catch; mọi lỗi được phân loại thành HttpError có mã trạng thái rõ ràng.
 * - Không có partial write: việc ghi chỉ diễn ra trong RPC `create_expert_plan` (một giao dịch Postgres).
 * - SUPABASE_SERVICE_ROLE_KEY chỉ được dùng qua lib/supabaseAdmin.ts (server-only).
 */
import { NextResponse } from 'next/server';
import { CONFIDENCE_GATE, computeConfidence, generateExpertPlan } from '@/lib/expertCalculator';
import { HttpError, authenticateRequest, readJsonBody, respondError } from '@/lib/apiHelpers';
import { parsePlanRequest } from '@/lib/planSchema';
import { AdminConfigError, getSupabaseAdmin } from '@/lib/supabaseAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 4_000;
const RPC_TIMEOUT_MS = 10_000;

interface RpcErrorLike {
  code?: string;
  message?: string;
  hint?: string;
  details?: string;
}

/** Chuyển lỗi của Supabase/Postgres thành HttpError rõ ràng, không lộ chi tiết DB cho production. */
function mapRpcError(e: RpcErrorLike): HttpError {
  const msg = e.message ?? '';
  const hint = `${e.code ?? '?'}: ${msg}`;
  if (msg.includes('consent_required')) return new HttpError(400, 'Bạn cần đồng ý cho phép lưu dữ liệu.', 'consent_required', hint);
  if (msg.includes('screening_required')) return new HttpError(400, 'Bạn cần xác nhận sàng lọc sức khỏe.', 'screening_required', hint);
  if (e.code === '23514') return new HttpError(422, 'Dữ liệu không thỏa ràng buộc của hệ thống.', 'check_violation', hint);
  if (e.code === '23503') return new HttpError(409, 'Tài khoản không tồn tại hoặc đã bị xóa.', 'user_missing', hint);
  if (e.code === 'PGRST202' || e.code === '42883') {
    return new HttpError(503, 'Cơ sở dữ liệu chưa được cài đặt đúng. Hãy chạy supabase/schema.sql.', 'schema_missing', hint);
  }
  if (/invalid api key|jwt/i.test(msg) || e.code === 'PGRST301') {
    return new HttpError(500, 'Máy chủ cấu hình khóa Supabase không hợp lệ.', 'bad_service_key', hint);
  }
  if (/abort|timeout/i.test(msg)) return new HttpError(504, 'Hệ thống lưu trữ phản hồi quá chậm, vui lòng thử lại.', 'timeout', hint);
  if (/fetch failed|network|ENOTFOUND|ECONNREFUSED/i.test(msg)) {
    return new HttpError(503, 'Không kết nối được hệ thống lưu trữ, vui lòng thử lại.', 'db_unreachable', hint);
  }
  return new HttpError(500, 'Không lưu được phác đồ, vui lòng thử lại.', 'rpc_failed', hint);
}

export async function POST(request: Request) {
  const requestId = crypto.randomUUID().slice(0, 8);
  try {
    const admin = getSupabaseAdmin(); // throws AdminConfigError nếu thiếu khóa
    const userId = await authenticateRequest('Bạn cần đăng nhập để lưu phác đồ.');

    const parsed = parsePlanRequest(await readJsonBody(request, MAX_BODY_BYTES));
    if (!parsed.ok) {
      throw new HttpError(400, 'Dữ liệu không hợp lệ.', 'validation', undefined, parsed.issues);
    }

    // Defense in depth: Zod đã bắt buộc đủ trường lõi, nhưng vẫn giữ cổng độ đầy đủ ở server
    const confidence = computeConfidence(parsed.data.profile);
    if (confidence.score <= CONFIDENCE_GATE) {
      throw new HttpError(400, `Thiếu hoặc sai thông tin: ${confidence.missing.join(', ')}.`, 'low_confidence');
    }

    let plan;
    try {
      plan = generateExpertPlan(parsed.data.profile);
    } catch (e) {
      throw new HttpError(500, 'Không tính được phác đồ.', 'calc_failed', e instanceof Error ? e.message : String(e));
    }
    const i = plan.inputs;

    // Một RPC = một giao dịch Postgres: hoặc lưu cả hồ sơ lẫn phác đồ, hoặc không lưu gì
    const { data, error } = await admin
      .rpc('create_expert_plan', {
        p_user_id: userId,
        p_profile: {
          age: i.age,
          sex: i.sex,
          weight_kg: i.weightKg,
          height_cm: i.heightCm,
          goal: i.goal,
          sessions_per_week: i.sessionsPerWeek,
          training_days: parsed.data.profile.trainingDays,
          activity_level: i.activityLevel,
          experience: i.experience,
          confidence_score: plan.confidence.score,
          consent: true,
          screening: true,
        },
        p_plan: plan,
        p_training_days: parsed.data.profile.trainingDays,
      })
      .abortSignal(AbortSignal.timeout(RPC_TIMEOUT_MS));

    if (error) throw mapRpcError(error);
    if (typeof data !== 'string') {
      throw new HttpError(500, 'Hệ thống lưu trữ trả về dữ liệu không mong đợi.', 'bad_rpc_result', JSON.stringify(data));
    }

    return NextResponse.json({ id: data, plan, requestId });
  } catch (e) {
    if (e instanceof AdminConfigError) {
      return respondError(new HttpError(500, 'Máy chủ chưa được cấu hình Supabase.', 'not_configured', e.message), requestId, 'api/plan');
    }
    return respondError(e, requestId, 'api/plan');
  }
}
