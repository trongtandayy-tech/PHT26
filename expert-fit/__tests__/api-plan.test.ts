import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ── Mock phụ thuộc ngoài: cookie, Supabase auth, Supabase admin ──
const state = {
  user: { id: 'user-123' } as { id: string } | null,
  authError: null as { name: string; message: string } | null,
  rpc: vi.fn(),
};

vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [] }) }));
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: { getUser: async () => ({ data: { user: state.authError ? null : state.user }, error: state.authError }) },
  }),
}));
// rpc(...) trả về builder có .abortSignal() như supabase-js thật
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ rpc: (...a: unknown[]) => ({ abortSignal: () => state.rpc(...a) }) }),
}));

import { POST } from '../app/api/plan/route';

const profile = {
  age: '30', sex: 'male', weightKg: '80', heightCm: '180',
  goal: 'bulk', sessionsPerWeek: '4', activityLevel: 'light', experience: 'beginner',
};
const ok = { profile, consent: true, screening: true };
const call = (body: unknown) =>
  POST(new Request('http://localhost/api/plan', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }));
const json = async (res: Response) => (await res.json()) as Record<string, any>;

describe('POST /api/plan — xác thực, validate, ghi', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://x.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-SECRET-key';
    state.user = { id: 'user-123' };
    state.authError = null;
    state.rpc.mockReset().mockResolvedValue({ data: 'plan-id', error: null });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('thành công: 200, trả id + plan + requestId; dùng user id từ PHIÊN', async () => {
    const res = await call(ok);
    const body = await json(res);
    expect(res.status).toBe(200);
    expect(body.id).toBe('plan-id');
    expect(body.requestId).toMatch(/^[0-9a-f-]{8}$/);
    const [name, args] = state.rpc.mock.calls[0];
    expect(name).toBe('create_expert_plan');
    expect(args.p_user_id).toBe('user-123');
    expect(args.p_profile.consent).toBe(true);
    expect(args.p_profile.screening).toBe(true);
  });

  it('chuỗi "72,5" được ép thành SỐ 72.5 (không còn là string)', async () => {
    const body = await json(await call({ ...ok, profile: { ...profile, weightKg: '72,5' } }));
    expect(body.plan.inputs.weightKg).toBe(72.5);
    expect(typeof state.rpc.mock.calls[0][1].p_profile.weight_kg).toBe('number');
  });

  it('401 khi chưa đăng nhập; không ghi gì', async () => {
    state.user = null;
    const res = await call(ok);
    expect(res.status).toBe(401);
    expect((await json(res)).code).toBe('unauthenticated');
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it('503 khi dịch vụ xác thực không với tới được', async () => {
    state.authError = { name: 'AuthRetryableFetchError', message: 'fetch failed' };
    const res = await call(ok);
    expect(res.status).toBe(503);
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it('500 not_configured khi thiếu SUPABASE_SERVICE_ROLE_KEY — không ném lỗi 500 ngầm', async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    const res = await call(ok);
    const body = await json(res);
    expect(res.status).toBe(500);
    expect(body.code).toBe('not_configured');
    expect(state.rpc).not.toHaveBeenCalled();
  });

  describe('Zod: từ chối dữ liệu sai kiểu / ngoài khoảng, báo đúng trường', () => {
    const bad = async (patch: Record<string, unknown>) => {
      const res = await call({ ...ok, profile: { ...profile, ...patch } });
      return { res, body: await json(res) };
    };

    it.each([
      ['hex "0x1F"', { age: '0x1F' }, 'profile.age'],
      ['số mũ "1e2"', { weightKg: '1e2' }, 'profile.weightKg'],
      ['có đơn vị "80kg"', { weightKg: '80kg' }, 'profile.weightKg'],
      ['chuỗi rỗng', { heightCm: '' }, 'profile.heightCm'],
      ['tuổi 17 (<18)', { age: '17' }, 'profile.age'],
      ['tuổi thập phân', { age: '25.5' }, 'profile.age'],
      ['cân nặng âm', { weightKg: '-70' }, 'profile.weightKg'],
      ['chiều cao 0', { heightCm: '0' }, 'profile.heightCm'],
      ['số buổi tập 9', { sessionsPerWeek: '9' }, 'profile.sessionsPerWeek'],
      ['mục tiêu lạ', { goal: 'hack' }, 'profile.goal'],
      ['giới tính lạ', { sex: 'other' }, 'profile.sex'],
      ['kinh nghiệm rỗng', { experience: '' }, 'profile.experience'],
    ])('400: %s', async (_label, patch, field) => {
      const { res, body } = await bad(patch);
      expect(res.status).toBe(400);
      expect(body.code).toBe('validation');
      expect(body.issues.map((i: { field: string }) => i.field)).toContain(field);
      expect(state.rpc).not.toHaveBeenCalled();
    });

    it('400: thiếu hẳn trường bắt buộc', async () => {
      const { weightKg: _omit, ...rest } = profile;
      const res = await call({ ...ok, profile: rest });
      expect(res.status).toBe(400);
    });

    it('400: từ chối khóa lạ (không âm thầm bỏ qua id/plan do client gửi)', async () => {
      const res = await call({ ...ok, user_id: 'attacker', plan: { energy: { targetKcal: 99999 } } });
      expect(res.status).toBe(400);
      expect(state.rpc).not.toHaveBeenCalled();
    });

    it('400: thiếu đồng ý hoặc sàng lọc', async () => {
      expect((await call({ ...ok, consent: false })).status).toBe(400);
      expect((await call({ profile, consent: true })).status).toBe(400);
    });

    it('400 bad_json và 413 quá lớn', async () => {
      expect((await json(await call('{không phải json'))).code).toBe('bad_json');
      expect((await call('x'.repeat(5000))).status).toBe(413);
    });
  });

  it('quy tắc an toàn ở server: BMI thấp + giảm mỡ ⇒ duy trì', async () => {
    const body = await json(await call({ ...ok, profile: { ...profile, weightKg: '50', goal: 'cut' } }));
    expect(body.plan.effectiveGoal).toBe('maintain');
    expect(body.plan.energy.adjustmentPct).toBe(0);
  });

  describe('phân loại lỗi RPC — không partial write, không 500 mù', () => {
    const rpcFails = async (error: Record<string, unknown>) => {
      state.rpc.mockResolvedValue({ data: null, error });
      const res = await call(ok);
      return { res, body: await json(res) };
    };

    it('PGRST202 (chưa chạy schema.sql) ⇒ 503 schema_missing', async () => {
      const { res, body } = await rpcFails({ code: 'PGRST202', message: 'Could not find the function' });
      expect(res.status).toBe(503);
      expect(body.code).toBe('schema_missing');
    });
    it('consent_required ⇒ 400', async () => {
      expect((await rpcFails({ code: '22023', message: 'consent_required' })).res.status).toBe(400);
    });
    it('23514 (vi phạm CHECK) ⇒ 422', async () => {
      expect((await rpcFails({ code: '23514', message: 'violates check constraint' })).res.status).toBe(422);
    });
    it('23503 (user không tồn tại) ⇒ 409', async () => {
      expect((await rpcFails({ code: '23503', message: 'foreign key' })).res.status).toBe(409);
    });
    it('Invalid API key ⇒ 500 bad_service_key', async () => {
      expect((await rpcFails({ message: 'Invalid API key' })).body.code).toBe('bad_service_key');
    });
    it('fetch failed ⇒ 503 db_unreachable', async () => {
      const { res, body } = await rpcFails({ message: 'TypeError: fetch failed' });
      expect(res.status).toBe(503);
      expect(body.code).toBe('db_unreachable');
    });
    it('RPC ném TimeoutError ⇒ 504', async () => {
      const e = new Error('The operation was aborted due to timeout');
      e.name = 'TimeoutError';
      state.rpc.mockRejectedValue(e);
      expect((await call(ok)).status).toBe(504);
    });
    it('lỗi không lường trước (throw) ⇒ 500 unexpected, có requestId, có ghi log server', async () => {
      state.rpc.mockRejectedValue(new Error('boom'));
      const res = await call(ok);
      const body = await json(res);
      expect(res.status).toBe(500);
      expect(body.code).toBe('unexpected');
      expect(body.requestId).toBeTruthy();
      expect(console.error).toHaveBeenCalled();
    });
    it('RPC trả dữ liệu không phải chuỗi id ⇒ 500 bad_rpc_result', async () => {
      state.rpc.mockResolvedValue({ data: { weird: true }, error: null });
      expect((await json(await call(ok))).code).toBe('bad_rpc_result');
    });
  });

  describe('không lộ bí mật', () => {
    it('production: không có `detail`, và khóa service không xuất hiện trong bất kỳ phản hồi nào', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      state.rpc.mockResolvedValue({ data: null, error: { message: 'relation "secret_table" … service-SECRET-key' } });
      const res = await call(ok);
      const text = JSON.stringify(await res.json());
      expect(res.status).toBe(500);
      expect(text).not.toContain('detail');
      expect(text).not.toContain('secret_table');
      expect(text).not.toContain('service-SECRET-key');
    });

    it('dev: kèm `detail` kỹ thuật để gỡ lỗi', async () => {
      vi.stubEnv('NODE_ENV', 'development');
      state.rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'function not found' } });
      expect((await json(await call(ok))).detail).toContain('PGRST202');
    });

    it('log phía server không chứa khóa service hay nội dung hồ sơ', async () => {
      state.rpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'lỗi gì đó' } });
      await call(ok);
      const logged = JSON.stringify([...(console.error as any).mock.calls, ...(console.warn as any).mock.calls]);
      expect(logged).not.toContain('service-SECRET-key');
      expect(logged).not.toContain('weightKg');
    });
  });
});
