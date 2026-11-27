import { describe, expect, it } from 'vitest';
import { createRateLimiter } from '../lib/rateLimit';

describe('createRateLimiter (cửa sổ trượt)', () => {
  const make = (max = 3, windowMs = 1000) => {
    let t = 1_000_000;
    const rl = createRateLimiter({ windowMs, max, now: () => t });
    return { rl, advance: (ms: number) => (t += ms) };
  };

  it('cho phép tới `max` yêu cầu rồi chặn, báo thời gian chờ', () => {
    const { rl } = make(3, 1000);
    expect([rl.check('a').ok, rl.check('a').ok, rl.check('a').ok]).toEqual([true, true, true]);
    const blocked = rl.check('a');
    expect(blocked.ok).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSec).toBe(1);
  });

  it('mở lại khi cửa sổ trượt qua; không đếm các yêu cầu bị chặn', () => {
    const { rl, advance } = make(2, 1000);
    rl.check('a');
    advance(400);
    rl.check('a');
    expect(rl.check('a').ok).toBe(false);
    advance(601); // yêu cầu đầu tiên (t=0) đã ra khỏi cửa sổ
    expect(rl.check('a').ok).toBe(true);
    expect(rl.check('a').ok).toBe(false);
  });

  it('mỗi khóa đếm riêng', () => {
    const { rl } = make(1);
    expect(rl.check('a').ok).toBe(true);
    expect(rl.check('a').ok).toBe(false);
    expect(rl.check('b').ok).toBe(true);
  });

  it('remaining giảm dần', () => {
    const { rl } = make(3);
    expect(rl.check('a').remaining).toBe(2);
    expect(rl.check('a').remaining).toBe(1);
    expect(rl.check('a').remaining).toBe(0);
  });

  it('dọn khóa hết hạn khi vượt maxKeys, bộ nhớ không phình vô hạn', () => {
    let t = 0;
    const rl = createRateLimiter({ windowMs: 1000, max: 1, now: () => t, maxKeys: 10 });
    for (let i = 0; i < 50; i++) rl.check(`u${i}`);
    expect(rl.size()).toBe(50);
    t = 5000;
    rl.check('moi');
    expect(rl.size()).toBeLessThanOrEqual(2);
  });

  it('reset xóa sạch', () => {
    const { rl } = make(1);
    rl.check('a');
    rl.reset();
    expect(rl.check('a').ok).toBe(true);
  });
});
