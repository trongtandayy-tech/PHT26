import nodemailer from 'nodemailer';
import { z } from 'zod';
import { createRateLimiter } from '@/lib/rateLimit';
import { AdminConfigError, getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { HttpError, readJsonBody, respondError } from '@/lib/apiHelpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const requestSchema = z.object({
  email: z.string().trim().email().max(254),
}).strict();

const recoveryLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 3 });
const GENERIC_SUCCESS_MESSAGE = 'Nếu email này có tài khoản, mã khôi phục sẽ được gửi. Hãy kiểm tra cả Thư rác.';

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
    const parsed = requestSchema.safeParse(await readJsonBody(request, 2_000));
    if (!parsed.success) {
      throw new HttpError(400, 'Nhập địa chỉ email hợp lệ.', 'invalid_recovery_request');
    }

    const email = parsed.data.email.toLowerCase();
    const limit = recoveryLimiter.check(email);
    if (!limit.ok) {
      throw new HttpError(
        429,
        'Bạn đã yêu cầu mã khôi phục quá nhiều lần. Hãy thử lại sau.',
        'recovery_rate_limited',
        undefined,
        undefined,
        { 'Retry-After': String(limit.retryAfterSec) },
      );
    }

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

    const admin = getSupabaseAdmin();
    const { data, error } = await admin.auth.admin.generateLink({
      type: 'recovery',
      email,
    });
    if (error) {
      if (error.status === 404 || error.code === 'user_not_found' || /user not found/i.test(error.message)) {
        return Response.json({ message: GENERIC_SUCCESS_MESSAGE });
      }
      throw new HttpError(502, 'Không tạo được mã khôi phục. Vui lòng thử lại sau.', 'recovery_token_generation_failed');
    }

    const otp = data.properties.email_otp;
    if (!/^\d{6}$/.test(otp)) {
      throw new HttpError(502, 'Supabase không trả về mã khôi phục hợp lệ.', 'recovery_token_invalid');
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
        subject: 'Mã khôi phục mật khẩu Sống Khoẻ',
        text: `Mã khôi phục mật khẩu của bạn là ${otp}. Mã chỉ dùng một lần. Nếu bạn không yêu cầu, hãy bỏ qua email này.`,
        html: `<div style="font-family:Arial,sans-serif;color:#14261f"><h2>Khôi phục mật khẩu Sống Khoẻ</h2><p>Mã xác minh của bạn:</p><p style="font-size:30px;font-weight:700;letter-spacing:6px;color:#1f5e39">${escapeHtml(otp)}</p><p>Mã chỉ dùng một lần. Nếu bạn không yêu cầu khôi phục mật khẩu, hãy bỏ qua email này.</p></div>`,
      });
    } catch (mailError) {
      throw new HttpError(
        502,
        'Không gửi được email khôi phục. Hãy kiểm tra cấu hình Gmail SMTP rồi thử lại.',
        'recovery_email_delivery_failed',
        mailError instanceof Error ? mailError.message : String(mailError),
      );
    } finally {
      transporter.close();
    }

    return Response.json({ message: GENERIC_SUCCESS_MESSAGE });
  } catch (error) {
    if (error instanceof AdminConfigError) {
      return respondError(
        new HttpError(500, 'Máy chủ chưa cấu hình Supabase Admin.', 'admin_not_configured', error.message),
        requestId,
        'send-recovery-otp',
      );
    }
    return respondError(error, requestId, 'send-recovery-otp');
  }
}
