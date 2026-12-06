import { createHmac } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  query: {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn(),
    upsert: vi.fn(),
    update: vi.fn(),
    is: vi.fn(),
    gt: vi.fn(),
  },
  admin: {
    from: vi.fn(),
    rpc: vi.fn(),
    auth: {
      admin: {
        createUser: vi.fn(),
        deleteUser: vi.fn(),
        getUserById: vi.fn(),
        updateUserById: vi.fn(),
      },
    },
  },
  sendMail: vi.fn(),
  closeTransport: vi.fn(),
  createTransport: vi.fn(),
  hashOtp: vi.fn(),
}));

vi.mock('@/lib/supabaseAdmin', () => ({
  AdminConfigError: class AdminConfigError extends Error {},
  getSupabaseAdmin: () => mocks.admin,
  hashOtp: mocks.hashOtp,
}));

vi.mock('nodemailer', () => ({
  default: { createTransport: mocks.createTransport },
  createTransport: mocks.createTransport,
}));

import { POST as sendOtp } from '../app/api/auth/send-otp/route';
import { POST as verifyOtp } from '../app/api/auth/verify-otp/route';

function jsonRequest(path: string, body: unknown) {
  return new Request(`http://localhost${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('custom signup OTP routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role';
    process.env.GMAIL_USER = 'sender@example.com';
    process.env.GMAIL_APP_PASSWORD = 'test-app-password';
    mocks.hashOtp.mockImplementation((otp: string) =>
      createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!).update(otp).digest(),
    );

    for (const method of ['select', 'eq', 'upsert', 'update', 'is', 'gt'] as const) {
      mocks.query[method].mockReturnValue(mocks.query);
    }
    mocks.admin.from.mockReturnValue(mocks.query);
    mocks.createTransport.mockReturnValue({
      sendMail: mocks.sendMail,
      close: mocks.closeTransport,
    });
    mocks.sendMail.mockResolvedValue({});
    mocks.admin.auth.admin.createUser.mockResolvedValue({
      data: { user: { id: 'user-123' } },
      error: null,
    });
    mocks.admin.auth.admin.updateUserById.mockResolvedValue({ error: null });
    mocks.admin.rpc.mockResolvedValue({
      data: [{ allowed: true, reason: null, retry_after_seconds: 0 }],
      error: null,
    });
  });

  it('creates an unconfirmed Supabase user and emails a six-digit OTP', async () => {
    mocks.query.maybeSingle.mockResolvedValue({ data: null, error: null });

    const response = await sendOtp(jsonRequest('/api/auth/send-otp', {
      email: ' Person@example.com ',
      password: 'strong-password',
      user_metadata: {
        full_name: 'Person Example',
        phone: '0901234567',
        date_of_birth: '1995-01-02',
      },
    }));

    expect(response.status).toBe(200);
    expect(mocks.admin.auth.admin.createUser).toHaveBeenCalledWith(expect.objectContaining({
      email: 'person@example.com',
      password: 'strong-password',
      email_confirm: false,
    }));
    const [rpcName, reservedOtp] = mocks.admin.rpc.mock.calls[0];
    expect(rpcName).toBe('reserve_otp_send');
    expect(reservedOtp.p_email).toBe('person@example.com');
    expect(reservedOtp.p_user_id).toBe('user-123');
    expect(reservedOtp.p_otp_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(reservedOtp.p_expires_at).toBeTruthy();

    const [{ text }] = mocks.sendMail.mock.calls[0];
    const otp = text.match(/\b\d{6}\b/)?.[0];
    expect(otp).toBeTruthy();
    expect(reservedOtp.p_otp_hash).toBe(createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!).update(otp!).digest('hex'));
  });

  it('identifies a missing OTP reservation function instead of reporting a generic database failure', async () => {
    mocks.query.maybeSingle.mockResolvedValue({ data: null, error: null });
    mocks.admin.rpc.mockResolvedValue({
      data: null,
      error: { code: 'PGRST202', message: 'reserve_otp_send not found' },
    });

    const response = await sendOtp(jsonRequest('/api/auth/send-otp', {
      email: 'person@example.com',
      password: 'strong-password',
      user_metadata: {
        full_name: 'Person Example',
        phone: '0901234567',
        date_of_birth: '1995-01-02',
      },
    }));

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      code: 'otp_reservation_function_missing',
      error: expect.stringContaining('Thiếu hàm giới hạn gửi OTP'),
    });
  });

  it('consumes a valid, unexpired OTP and confirms its Supabase account', async () => {
    const otp = '314159';
    const hash = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!).update(otp).digest('hex');
    mocks.query.maybeSingle
      .mockResolvedValueOnce({
        data: {
          email: 'person@example.com',
          user_id: 'user-123',
          otp_code: hash,
          expires_at: new Date(Date.now() + 60_000).toISOString(),
          attempts: 0,
          verified_at: null,
        },
        error: null,
      })
      .mockResolvedValueOnce({ data: { user_id: 'user-123' }, error: null });

    const response = await verifyOtp(jsonRequest('/api/auth/verify-otp', {
      email: 'person@example.com',
      otp,
    }));

    expect(response.status).toBe(200);
    expect(mocks.query.update).toHaveBeenCalledWith(expect.objectContaining({
      otp_code: null,
      verified_at: expect.any(String),
    }));
    expect(mocks.admin.auth.admin.updateUserById).toHaveBeenCalledWith(
      'user-123',
      { email_confirm: true },
    );
    expect(await response.json()).toMatchObject({ verified: true });
  });
});
