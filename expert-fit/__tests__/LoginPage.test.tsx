// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { signInWithOAuth, signInWithPassword, push, refresh } = vi.hoisted(() => ({
  signInWithOAuth: vi.fn(),
  signInWithPassword: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh }),
}));

vi.mock('@/lib/supabaseClient', () => ({
  getSupabaseBrowserClient: () => ({
    auth: { signInWithOAuth, signInWithPassword },
  }),
}));

import LoginPage from '../app/login/page';

describe('LoginPage Google OAuth', () => {
  beforeEach(() => {
    signInWithOAuth.mockReset().mockResolvedValue({ error: null });
    signInWithPassword.mockReset().mockResolvedValue({ error: null });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ message: 'Mã xác thực đã được gửi.' }),
      { status: 200 },
    )));
    push.mockReset();
    refresh.mockReset();
    window.history.replaceState({}, '', '/login');
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('starts Google OAuth and sends users to the safe requested page after callback', async () => {
    window.history.replaceState({}, '', '/login?next=%2Fdashboard');
    render(<LoginPage />);

    expect(screen.getByRole('img', { name: 'Mascot PHT - Kỷ luật thép, Sức khỏe vàng' })).toBeTruthy();
    expect(document.querySelector('video')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /tiếp tục với google/i }));

    await waitFor(() => expect(signInWithOAuth).toHaveBeenCalledTimes(1));
    const [authOptions] = signInWithOAuth.mock.calls[0];
    expect(authOptions.provider).toBe('google');
    const redirectTo = new URL(authOptions.options.redirectTo);
    expect(redirectTo.pathname).toBe('/auth/callback');
    expect(redirectTo.searchParams.get('next')).toBe('/dashboard');
    expect(redirectTo.searchParams.get('provider')).toBe('google');
  });

  it('requests a signup OTP, verifies it, signs in, and returns to the public home page', async () => {
    render(<LoginPage />);
    fireEvent.click(screen.getByRole('button', { name: /đăng ký ngay/i }));
    fireEvent.change(screen.getByLabelText('Họ và tên'), { target: { value: 'Nguyen Van A' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@example.com' } });
    fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: '0901234567' } });
    fireEvent.change(screen.getByLabelText('Ngày tháng năm sinh'), { target: { value: '1995-01-02' } });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'password123' } });
    fireEvent.change(screen.getByLabelText('Xác nhận lại mật khẩu'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng ký tài khoản' }));

    expect(await screen.findByLabelText('Mã xác nhận')).toBeTruthy();
    expect(fetch).toHaveBeenNthCalledWith(1, '/api/auth/send-otp', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        email: 'new@example.com',
        password: 'password123',
        user_metadata: {
          full_name: 'Nguyen Van A',
          phone: '0901234567',
          date_of_birth: '1995-01-02',
        },
      }),
    }));

    vi.mocked(fetch).mockResolvedValueOnce(new Response(
      JSON.stringify({ verified: true }),
      { status: 200 },
    ));
    fireEvent.change(screen.getByLabelText('Mã xác nhận'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác minh email' }));

    await waitFor(() => {
      expect(fetch).toHaveBeenNthCalledWith(2, '/api/auth/verify-otp', expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ email: 'new@example.com', otp: '123456' }),
      }));
      expect(signInWithPassword).toHaveBeenCalledWith({ email: 'new@example.com', password: 'password123' });
      expect(push).toHaveBeenCalledWith('/');
    });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('does not submit signup when passwords do not match', async () => {
    render(<LoginPage />);
    fireEvent.click(screen.getByRole('button', { name: /đăng ký ngay/i }));
    fireEvent.change(screen.getByLabelText('Họ và tên'), { target: { value: 'Nguyen Van A' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@example.com' } });
    fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: '0901234567' } });
    fireEvent.change(screen.getByLabelText('Ngày tháng năm sinh'), { target: { value: '1995-01-02' } });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'password123' } });
    fireEvent.change(screen.getByLabelText('Xác nhận lại mật khẩu'), { target: { value: 'different123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng ký tài khoản' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Mật khẩu xác nhận không khớp.');
    expect(fetch).not.toHaveBeenCalled();
  });
});
