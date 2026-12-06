import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { AdminConfigError, getSupabaseAdmin, hashOtp } from '@/lib/supabaseAdmin';
import { HttpError, readJsonBody, respondError } from '@/lib/apiHelpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_ATTEMPTS = 5;

const requestSchema = z.object({
  email: z.string().trim().email().max(254),
  otp: z.string().regex(/^\d{6}$/),
}).strict();

interface OtpRow {
  email: string;
  user_id: string;
  otp_code: string | null;
  expires_at: string;
  attempts: number;
  verified_at: string | null;
}

function databaseError(error: { message: string; code?: string }) {
  if (error.code === 'PGRST205' || error.code === '42P01') {
    return new HttpError(
      503,
      'Bảng xác minh OTP chưa được tạo trong Supabase.',
      'otp_schema_missing',
      'Chạy supabase/otp_verifications.sql trong SQL Editor.',
    );
  }
  if (error.code === 'PGRST204' || error.code === '42703') {
    return new HttpError(
      503,
      'Cấu trúc bảng OTP trong Supabase chưa khớp với ứng dụng.',
      'otp_schema_outdated',
      error.message,
    );
  }
  if (error.code === '42501') {
    return new HttpError(
      503,
      'Supabase từ chối quyền truy cập dữ liệu OTP.',
      'otp_permission_denied',
      'Kiểm tra quyền service_role trên bảng otp_verifications.',
    );
  }
  return new HttpError(503, 'Không truy cập được dữ liệu xác minh OTP.', 'otp_database_error', error.message);
}

export async function POST(request: Request) {
  const requestId = crypto.randomUUID().slice(0, 8);

  try {
    const parsed = requestSchema.safeParse(await readJsonBody(request, 2_000));
    if (!parsed.success) {
      throw new HttpError(400, 'Nhập email hợp lệ và mã OTP gồm 6 chữ số.', 'invalid_otp_request');
    }

    const email = parsed.data.email.toLowerCase();
    const admin = getSupabaseAdmin();
    const { data: record, error: lookupError } = await admin
      .from('otp_verifications')
      .select('email,user_id,otp_code,expires_at,attempts,verified_at')
      .eq('email', email)
      .maybeSingle<OtpRow>();
    if (lookupError) throw databaseError(lookupError);
    if (!record || record.verified_at || !record.otp_code) {
      throw new HttpError(400, 'Không tìm thấy mã đang chờ xác minh. Hãy yêu cầu gửi mã mới.', 'otp_not_found');
    }

    const now = new Date();
    if (new Date(record.expires_at).getTime() <= now.getTime()) {
      const { error } = await admin
        .from('otp_verifications')
        .update({ otp_code: null })
        .eq('email', email)
        .eq('otp_code', record.otp_code);
      if (error) throw databaseError(error);
      throw new HttpError(400, 'Mã OTP đã hết hạn. Hãy yêu cầu gửi mã mới.', 'otp_expired');
    }
    if (record.attempts >= MAX_ATTEMPTS) {
      throw new HttpError(429, 'Bạn đã nhập sai quá số lần cho phép. Hãy yêu cầu mã mới.', 'otp_attempt_limit');
    }

    const expectedHash = Buffer.from(record.otp_code, 'hex');
    const suppliedHash = hashOtp(parsed.data.otp);
    const matches = expectedHash.length === suppliedHash.length && timingSafeEqual(expectedHash, suppliedHash);
    if (!matches) {
      const { data: updated, error } = await admin
        .from('otp_verifications')
        .update({ attempts: record.attempts + 1 })
        .eq('email', email)
        .eq('attempts', record.attempts)
        .eq('otp_code', record.otp_code)
        .is('verified_at', null)
        .select('email')
        .maybeSingle();
      if (error) throw databaseError(error);
      if (!updated) {
        throw new HttpError(409, 'Mã vừa được xác minh hoặc đã thay đổi. Hãy thử lại với mã mới nhất.', 'otp_changed');
      }
      throw new HttpError(400, 'Mã OTP không chính xác.', 'otp_invalid');
    }

    const verifiedAt = now.toISOString();
    const { data: consumed, error: consumeError } = await admin
      .from('otp_verifications')
      .update({ otp_code: null, verified_at: verifiedAt })
      .eq('email', email)
      .eq('otp_code', record.otp_code)
      .is('verified_at', null)
      .gt('expires_at', verifiedAt)
      .select('user_id')
      .maybeSingle<{ user_id: string }>();
    if (consumeError) throw databaseError(consumeError);
    if (!consumed) {
      throw new HttpError(409, 'Mã đã được sử dụng hoặc hết hạn. Hãy yêu cầu mã mới.', 'otp_already_used');
    }

    const { error: confirmError } = await admin.auth.admin.updateUserById(consumed.user_id, {
      email_confirm: true,
    });
    if (confirmError) {
      const { error: restoreError } = await admin
        .from('otp_verifications')
        .update({ otp_code: record.otp_code, verified_at: null })
        .eq('email', email)
        .eq('verified_at', verifiedAt);
      if (restoreError) console.error(`[verify-otp ${requestId}] failed to restore OTP after auth error`, restoreError.message);
      throw new HttpError(503, 'Không thể xác nhận tài khoản lúc này. Hãy thử lại sau.', 'auth_confirmation_failed', confirmError.message);
    }

    return Response.json({ message: 'Email đã được xác minh thành công.', verified: true });
  } catch (error) {
    if (error instanceof AdminConfigError) {
      return respondError(new HttpError(500, 'Máy chủ chưa cấu hình Supabase Admin.', 'admin_not_configured', error.message), requestId, 'verify-otp');
    }
    return respondError(error, requestId, 'verify-otp');
  }
}
