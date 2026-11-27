/**
 * apiHelpers.ts — phần dùng chung cho các route handler: lỗi HTTP có kiểu, xác thực phiên, đọc body có giới hạn,
 * và hàm trả lỗi thống nhất (có requestId, log phía server, chỉ lộ chi tiết kỹ thuật khi chạy dev).
 */
import 'server-only';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import type { FieldIssue } from './planSchema';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string,
    /** Chi tiết kỹ thuật: chỉ gửi về client khi chạy dev. */
    public devHint?: string,
    public issues?: FieldIssue[],
    public headers?: Record<string, string>,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

/** Xác thực bằng cookie phiên (không bao giờ tin user id do client gửi). Trả về user id. */
export async function authenticateRequest(unauthenticatedMessage = 'Bạn cần đăng nhập.'): Promise<string> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) {
    throw new HttpError(500, 'Máy chủ chưa được cấu hình Supabase.', 'not_configured', 'Thiếu NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY');
  }

  const cookieStore = await cookies();
  const client = createServerClient(url, anon, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: () => {
        /* các route này không làm mới cookie */
      },
    },
  });
  const { data, error } = await client.auth.getUser();
  if (error?.name === 'AuthRetryableFetchError') {
    throw new HttpError(503, 'Không xác thực được lúc này, vui lòng thử lại.', 'auth_unavailable', error.message);
  }
  if (error || !data.user) throw new HttpError(401, unauthenticatedMessage, 'unauthenticated');
  return data.user.id;
}

/** Đọc JSON với giới hạn kích thước (kiểm tra cả Content-Length lẫn số byte thật). */
export async function readJsonBody(request: Request, maxBytes: number): Promise<unknown> {
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > maxBytes) throw new HttpError(413, 'Dữ liệu gửi lên quá lớn.', 'too_large');
  const text = await request.text();
  if (new TextEncoder().encode(text).length > maxBytes) {
    throw new HttpError(413, 'Dữ liệu gửi lên quá lớn.', 'too_large');
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'Dữ liệu không phải JSON hợp lệ.', 'bad_json');
  }
}

/**
 * Trả lỗi thống nhất. Log phía server: 4xx mức cảnh báo, 5xx mức lỗi.
 * KHÔNG BAO GIỜ log nội dung tin nhắn, hồ sơ sức khỏe hay khóa API.
 */
export function respondError(e: unknown, requestId: string, tag: string) {
  const isDev = process.env.NODE_ENV !== 'production';
  let http: HttpError;

  if (e instanceof HttpError) {
    http = e;
  } else if (e instanceof Error && (e.name === 'AbortError' || e.name === 'TimeoutError')) {
    http = new HttpError(504, 'Hệ thống phản hồi quá chậm, vui lòng thử lại.', 'timeout', e.message);
  } else {
    http = new HttpError(500, 'Đã có lỗi không xác định, vui lòng thử lại.', 'unexpected', e instanceof Error ? e.message : String(e));
  }

  const line = `[${tag} ${requestId}] ${http.status} ${http.code}${http.devHint ? ` — ${http.devHint}` : ''}`;
  if (http.status >= 500) console.error(line, e instanceof Error && !(e instanceof HttpError) ? e.stack : '');
  else console.warn(line);

  return NextResponse.json(
    {
      error: http.message,
      code: http.code,
      requestId,
      ...(http.issues ? { issues: http.issues } : {}),
      ...(isDev && http.devHint ? { detail: http.devHint } : {}),
    },
    { status: http.status, headers: http.headers },
  );
}
