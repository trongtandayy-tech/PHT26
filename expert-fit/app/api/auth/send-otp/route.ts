import { randomInt } from 'node:crypto';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import { AdminConfigError, getSupabaseAdmin, hashOtp } from '@/lib/supabaseAdmin';
import { HttpError, readJsonBody, respondError } from '@/lib/apiHelpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const OTP_LIFETIME_MS = 5 * 60 * 1000;

const requestSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128).optional(),
  user_metadata: z.object({
    full_name: z.string().trim().min(1).max(150),
    phone: z.string().trim().min(1).max(30),
    date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }).strict().optional(),
}).strict();

interface OtpRow {
  email: string;
  user_id: string;
  otp_code: string | null;
  expires_at: string;
  attempts: number;
  last_sent_at: string | null;
  window_started_at: string;
  send_count: number;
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
  if (error.code === 'PGRST202' || error.code === 'PGRST203') {
    return new HttpError(
      503,
      'Thiếu hàm giới hạn gửi OTP trong Supabase.',
      'otp_reservation_function_missing',
      'Cần áp dụng hàm reserve_otp_send trong supabase/otp_verifications.sql.',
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
      'Kiểm tra quyền service_role trên bảng OTP và hàm reserve_otp_send.',
    );
  }
  return new HttpError(503, 'Không truy cập được dữ liệu xác minh OTP.', 'otp_database_error', error.message);
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] ?? character);
}

export async function POST(request: Request) {
  const requestId = crypto.randomUUID().slice(0, 8);

  try {
    const body = await readJsonBody(request, 8_000);
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(400, 'Email, mật khẩu hoặc thông tin đăng ký không hợp lệ.', 'invalid_signup');
    }

    const email = parsed.data.email.toLowerCase();
    const admin = getSupabaseAdmin();
    const gmailUser = process.env.GMAIL_USER?.trim();
    const appPassword = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, '');
    if (!gmailUser || !appPassword) {
      throw new HttpError(
        500,
        'Máy chủ chưa cấu hình dịch vụ gửi email.',
        'mail_not_configured',
        'Thiếu GMAIL_USER hoặc GMAIL_APP_PASSWORD.',
      );
    }

    const { data: existing, error: lookupError } = await admin
      .from('otp_verifications')
      .select('email,user_id,otp_code,expires_at,attempts,last_sent_at,window_started_at,send_count,verified_at')
      .eq('email', email)
      .maybeSingle<OtpRow>();
    if (lookupError) throw databaseError(lookupError);

    let userId: string;
    let newUser = false;
    let existingAuthUser = Boolean(existing);
    if (existing) {
      userId = existing.user_id;
      if (existing.verified_at) {
        throw new HttpError(409, 'Email này đã được xác minh. Hãy đăng nhập.', 'already_verified');
      }

      const { data: userResult, error: userError } = await admin.auth.admin.getUserById(userId);
      if (userError || !userResult.user) {
        throw new HttpError(503, 'Không kiểm tra được tài khoản. Vui lòng thử lại.', 'auth_user_lookup_failed', userError?.message);
      }
      if (userResult.user.email_confirmed_at) {
        const { error } = await admin
          .from('otp_verifications')
          .update({ otp_code: null, verified_at: new Date().toISOString() })
          .eq('email', email);
        if (error) throw databaseError(error);
        throw new HttpError(409, 'Email này đã được xác minh. Hãy đăng nhập.', 'already_verified');
      }

    } else {
      if (!parsed.data.password || !parsed.data.user_metadata) {
        throw new HttpError(400, 'Hãy nhập đầy đủ thông tin để tạo tài khoản trước khi gửi mã.', 'signup_details_required');
      }
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password: parsed.data.password,
        email_confirm: false,
        user_metadata: parsed.data.user_metadata,
      });
      if (error || !data.user) {
        if (error?.status === 422) {
          const { data: matches, error: findError } = await admin.rpc(
            'find_auth_user_by_email',
            { p_email: email },
          );
          if (findError) {
            throw new HttpError(
              503,
              'Không thể tiếp tục xác minh tài khoản đã đăng ký trước đó. Hãy áp dụng supabase/otp_verifications.sql.',
              'legacy_auth_lookup_failed',
              findError.message,
            );
          }
          const legacyUser = Array.isArray(matches)
            ? matches.find((item): item is { user_id: string; email_confirmed: boolean } =>
              typeof item === 'object'
              && item !== null
              && 'user_id' in item
              && typeof item.user_id === 'string'
              && 'email_confirmed' in item
              && typeof item.email_confirmed === 'boolean')
            : null;
          if (legacyUser && !legacyUser.email_confirmed) {
            userId = legacyUser.user_id;
            existingAuthUser = true;
          } else {
            throw new HttpError(
              409,
              'Email này đã được đăng ký. Hãy đăng nhập hoặc dùng một email khác.',
              'email_already_registered',
            );
          }
        } else {
          throw new HttpError(503, 'Không tạo được tài khoản Supabase.', 'auth_user_create_failed', error?.message);
        }
      } else {
        userId = data.user.id;
        newUser = true;
      }
    }

    const now = new Date();
    const otp = String(randomInt(100_000, 1_000_000));
    const otpHash = hashOtp(otp).toString('hex');
    const previousState = existing ? {
      otp_code: existing.otp_code,
      expires_at: existing.expires_at,
      attempts: existing.attempts,
      last_sent_at: existing.last_sent_at,
      window_started_at: existing.window_started_at,
      send_count: existing.send_count,
      verified_at: existing.verified_at,
    } : null;

    const { data: reservations, error: reserveError } = await admin.rpc('reserve_otp_send', {
      p_email: email,
      p_user_id: userId,
      p_otp_hash: otpHash,
      p_expires_at: new Date(now.getTime() + OTP_LIFETIME_MS).toISOString(),
    });
    if (reserveError) {
      if (newUser) await admin.auth.admin.deleteUser(userId);
      throw databaseError(reserveError);
    }
    const reservation = Array.isArray(reservations) ? reservations[0] : null;
    if (!reservation || reservation.allowed !== true) {
      if (newUser) await admin.auth.admin.deleteUser(userId);
      if (reservation?.reason === 'cooldown') {
        throw new HttpError(
          429,
          'Vui lòng đợi trước khi yêu cầu gửi lại mã.',
          'otp_resend_cooldown',
          undefined,
          undefined,
          { 'Retry-After': String(reservation.retry_after_seconds ?? 60) },
        );
      }
      if (reservation?.reason === 'daily_limit') {
        throw new HttpError(429, 'Đã đạt giới hạn gửi mã trong ngày. Vui lòng thử lại sau.', 'otp_daily_limit');
      }
      if (reservation?.reason === 'verified') {
        throw new HttpError(409, 'Email này đã được xác minh. Hãy đăng nhập.', 'already_verified');
      }
      throw new HttpError(503, 'Không thể tạo yêu cầu gửi mã OTP.', 'otp_reservation_failed');
    }

    if (existingAuthUser && parsed.data.password) {
      const { error } = await admin.auth.admin.updateUserById(userId, {
        password: parsed.data.password,
        ...(parsed.data.user_metadata ? { user_metadata: parsed.data.user_metadata } : {}),
      });
      if (error) {
        if (previousState) {
          const { error: restoreError } = await admin
            .from('otp_verifications')
            .update(previousState)
            .eq('email', email);
          if (restoreError) console.error(`[send-otp ${requestId}] failed to restore OTP row`, restoreError.message);
        }
        throw new HttpError(503, 'Không cập nhật được tài khoản đang chờ xác minh.', 'auth_user_update_failed', error.message);
      }
    }

    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      auth: { user: gmailUser, pass: appPassword },
    });

    try {
      await transporter.sendMail({
        from: { name: 'Sống Khoẻ', address: gmailUser },
        to: email,
        subject: 'Mã xác thực tài khoản Sống Khoẻ',
        text: `Mã xác thực của bạn là ${otp}. Mã có hiệu lực trong 5 phút. Không chia sẻ mã này với bất kỳ ai.`,
        html: `<div style="font-family:Arial,sans-serif;color:#14261f"><h2>Xác minh tài khoản Sống Khoẻ</h2><p>Mã xác thực của bạn:</p><p style="font-size:30px;font-weight:700;letter-spacing:6px;color:#1f5e39">${escapeHtml(otp)}</p><p>Mã có hiệu lực trong 5 phút. Không chia sẻ mã này với bất kỳ ai.</p></div>`,
      });
    } catch (mailError) {
      const restore = previousState ?? {
        otp_code: null,
        expires_at: now.toISOString(),
        attempts: 0,
        last_sent_at: null,
        window_started_at: now.toISOString(),
        send_count: 0,
        verified_at: null,
      };
      const { error: restoreError } = await admin
        .from('otp_verifications')
        .update(restore)
        .eq('email', email);
      if (restoreError) console.error(`[send-otp ${requestId}] failed to restore OTP row`, restoreError.message);
      throw new HttpError(
        502,
        'Không gửi được email OTP. Hãy kiểm tra cấu hình Gmail SMTP và thử lại.',
        'email_delivery_failed',
        mailError instanceof Error ? mailError.message : String(mailError),
      );
    } finally {
      transporter.close();
    }

    return Response.json({ message: 'Mã xác thực đã được gửi. Mã có hiệu lực trong 5 phút.' });
  } catch (error) {
    if (error instanceof AdminConfigError) {
      return respondError(new HttpError(500, 'Máy chủ chưa cấu hình Supabase Admin.', 'admin_not_configured', error.message), requestId, 'send-otp');
    }
    return respondError(error, requestId, 'send-otp');
  }
}
