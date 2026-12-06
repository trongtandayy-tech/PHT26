// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { verifyOtp, getSession, updateUser, push, refresh } = vi.hoisted(() => ({
  verifyOtp: vi.fn(),
  getSession: vi.fn(),
  updateUser: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh }),
}));

vi.mock('@/lib/supabaseClient', () => ({
  getSupabaseBrowserClient: () => ({
    auth: { verifyOtp, getSession, updateUser },
  }),
}));

import ForgotPasswordPage from '../app/forgot-password/page';
import ResetPasswordPage from '../app/reset-password/page';

describe('password recovery', () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ message: 'Mã khôi phục đã được gửi.' }),
      { status: 200 },
    )));
    verifyOtp.mockReset().mockResolvedValue({ data: { session: { user: {} } }, error: null });
    getSession.mockReset().mockResolvedValue({ data: { session: { user: {} } }, error: null });
    updateUser.mockReset().mockResolvedValue({ error: null });
    push.mockReset();
    refresh.mockReset();
    window.history.replaceState({}, '', '/forgot-password');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('requests a recovery email and accepts its OTP', async () => {
    render(<ForgotPasswordPage />);
    fireEvent.change(screen.getByLabelText('Email đăng ký'), {
      target: { value: 'person@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi mã khôi phục' }));

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    expect(fetch).toHaveBeenCalledWith('/api/auth/send-recovery-otp', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ email: 'person@example.com' }),
    }));
    expect(await screen.findByLabelText('Mã khôi phục')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Mã khôi phục'), { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác minh mã' }));
    await waitFor(() => {
      expect(verifyOtp).toHaveBeenCalledWith({
        email: 'person@example.com',
        token: '654321',
        type: 'recovery',
      });
      expect(push).toHaveBeenCalledWith('/reset-password');
    });
  });

  it('updates the password only when the confirmation matches', async () => {
    render(<ResetPasswordPage />);
    const passwordInput = await screen.findByLabelText('Mật khẩu mới');
    fireEvent.change(passwordInput, { target: { value: 'new-password-123' } });
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu mới'), {
      target: { value: 'new-password-123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu mật khẩu mới' }));

    await waitFor(() => expect(updateUser).toHaveBeenCalledWith({ password: 'new-password-123' }));
    expect((await screen.findByRole('status')).textContent).toContain('Mật khẩu đã được cập nhật');
  });
});
