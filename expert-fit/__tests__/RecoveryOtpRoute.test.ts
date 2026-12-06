import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  generateLink: vi.fn(),
  sendMail: vi.fn(),
  close: vi.fn(),
  createTransport: vi.fn(),
}));

vi.mock('@/lib/supabaseAdmin', () => ({
  AdminConfigError: class AdminConfigError extends Error {},
  getSupabaseAdmin: () => ({ auth: { admin: { generateLink: mocks.generateLink } } }),
}));

vi.mock('nodemailer', () => ({
  default: { createTransport: mocks.createTransport },
  createTransport: mocks.createTransport,
}));

import { POST } from '../app/api/auth/send-recovery-otp/route';

function jsonRequest(body: unknown) {
  return new Request('http://localhost/api/auth/send-recovery-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('send recovery OTP route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role';
    process.env.GMAIL_USER = 'sender@example.com';
    process.env.GMAIL_APP_PASSWORD = 'test-app-password';
    mocks.generateLink.mockResolvedValue({
      data: { properties: { email_otp: '654321' } },
      error: null,
    });
    mocks.sendMail.mockResolvedValue({});
    mocks.createTransport.mockReturnValue({ sendMail: mocks.sendMail, close: mocks.close });
  });

  it('creates a recovery OTP and sends it through the configured Gmail transport', async () => {
    const response = await POST(jsonRequest({ email: ' Person@example.com ' }));

    expect(response.status).toBe(200);
    expect(mocks.generateLink).toHaveBeenCalledWith({
      type: 'recovery',
      email: 'person@example.com',
    });
    expect(mocks.sendMail).toHaveBeenCalledWith(expect.objectContaining({
      to: 'person@example.com',
      text: expect.stringContaining('654321'),
    }));
    expect(mocks.close).toHaveBeenCalledTimes(1);
    expect(await response.json()).toMatchObject({ message: expect.stringContaining('Nếu email này có tài khoản') });
  });

  it('returns the same response when Supabase has no matching account', async () => {
    mocks.generateLink.mockResolvedValue({
      data: null,
      error: Object.assign(new Error('User not found'), { status: 404, code: 'user_not_found' }),
    });

    const response = await POST(jsonRequest({ email: 'missing@example.com' }));

    expect(response.status).toBe(200);
    expect(mocks.sendMail).not.toHaveBeenCalled();
    expect(await response.json()).toMatchObject({ message: expect.stringContaining('Nếu email này có tài khoản') });
  });

  it('surfaces recovery delivery failures', async () => {
    mocks.sendMail.mockRejectedValue(new Error('SMTP unavailable'));

    const response = await POST(jsonRequest({ email: 'person@example.com' }));

    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({
      code: 'recovery_email_delivery_failed',
      error: expect.stringContaining('Không gửi được email khôi phục'),
    });
    expect(mocks.close).toHaveBeenCalledTimes(1);
  });
});
