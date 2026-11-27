/**
 * chatLimits.ts — hạn mức dùng trợ lý AI cho mỗi người dùng (chống đốt hạn mức API/chi phí).
 * Để ở file riêng vì route.ts của Next chỉ được export các tên hợp lệ (POST, runtime, ...).
 */
import { createRateLimiter, type RateLimitResult } from './rateLimit';

const perMinute = createRateLimiter({ windowMs: 60_000, max: 8 });
const perDay = createRateLimiter({ windowMs: 24 * 60 * 60_000, max: 80 });

export const chatLimiters = {
  /** Một yêu cầu phải qua cả hạn mức theo phút lẫn theo ngày. */
  check(userId: string): RateLimitResult & { scope?: 'minute' | 'day' } {
    const m = perMinute.check(userId);
    if (!m.ok) return { ...m, scope: 'minute' };
    const d = perDay.check(userId);
    if (!d.ok) return { ...d, scope: 'day' };
    return { ok: true, remaining: Math.min(m.remaining, d.remaining), retryAfterSec: 0 };
  },
  reset() {
    perMinute.reset();
    perDay.reset();
  },
};
