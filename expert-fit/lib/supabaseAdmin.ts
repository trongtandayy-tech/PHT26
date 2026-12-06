/**
 * supabaseAdmin.ts — client dùng SUPABASE_SERVICE_ROLE_KEY (bỏ qua RLS).
 * `import 'server-only'` khiến Next.js BÁO LỖI BUILD nếu file này bị import từ client component,
 * nên khóa không thể lọt vào bundle của trình duyệt. Khóa cũng không có tiền tố NEXT_PUBLIC_.
 */
import 'server-only';
import { createHmac } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export class AdminConfigError extends Error {
  constructor(public missing: string[]) {
    super(`Thiếu biến môi trường: ${missing.join(', ')}`);
    this.name = 'AdminConfigError';
  }
}

/** HMAC protects short numeric OTPs against offline guessing if the OTP table leaks. */
export function hashOtp(otp: string): Buffer {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new AdminConfigError(['SUPABASE_SERVICE_ROLE_KEY']);
  return createHmac('sha256', key).update(otp).digest();
}

/** Tạo client mới cho mỗi request (không cache) để luôn đọc đúng cấu hình hiện tại. */
export function getSupabaseAdmin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const missing = [!url && 'NEXT_PUBLIC_SUPABASE_URL', !key && 'SUPABASE_SERVICE_ROLE_KEY'].filter(Boolean) as string[];
  if (missing.length || !url || !key) throw new AdminConfigError(missing);
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
