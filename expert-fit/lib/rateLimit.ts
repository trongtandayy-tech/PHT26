/**
 * rateLimit.ts — giới hạn tần suất kiểu cửa sổ trượt, lưu trong bộ nhớ của tiến trình.
 * LƯU Ý: bộ đếm nằm trong RAM của từng instance. Khi chạy nhiều instance/serverless, mỗi instance đếm riêng
 * nên giới hạn thực tế cao hơn; production nên dùng kho chung (Redis/Upstash hoặc bảng Supabase).
 */
export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  retryAfterSec: number;
}

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  /** Chỉ để test: thay đồng hồ. */
  now?: () => number;
  /** Ngưỡng số khóa để kích hoạt dọn dẹp. */
  maxKeys?: number;
}

export function createRateLimiter({ windowMs, max, now = Date.now, maxKeys = 5000 }: RateLimiterOptions) {
  const hits = new Map<string, number[]>();

  function prune(list: number[], t: number): number[] {
    const cutoff = t - windowMs;
    let i = 0;
    while (i < list.length && list[i] <= cutoff) i++;
    return i === 0 ? list : list.slice(i);
  }

  function sweep(t: number) {
    for (const [key, list] of hits) {
      const kept = prune(list, t);
      if (kept.length === 0) hits.delete(key);
      else if (kept !== list) hits.set(key, kept);
    }
  }

  return {
    check(key: string): RateLimitResult {
      const t = now();
      if (hits.size > maxKeys) sweep(t);
      const list = prune(hits.get(key) ?? [], t);
      if (list.length >= max) {
        hits.set(key, list);
        return { ok: false, remaining: 0, retryAfterSec: Math.max(1, Math.ceil((list[0] + windowMs - t) / 1000)) };
      }
      list.push(t);
      hits.set(key, list);
      return { ok: true, remaining: max - list.length, retryAfterSec: 0 };
    },
    reset() {
      hits.clear();
    },
    /** Chỉ để test/giám sát. */
    size: () => hits.size,
  };
}
