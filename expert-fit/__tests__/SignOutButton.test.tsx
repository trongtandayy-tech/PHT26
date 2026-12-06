// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { signOut, replace, refresh } = vi.hoisted(() => ({
  signOut: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh }),
}));

vi.mock('@/lib/supabaseClient', () => ({
  getSupabaseBrowserClient: () => ({ auth: { signOut } }),
}));

import SignOutButton from '../components/SignOutButton';

describe('SignOutButton', () => {
  afterEach(cleanup);

  beforeEach(() => {
    signOut.mockReset().mockResolvedValue({ error: null });
    replace.mockReset();
    refresh.mockReset();
  });

  it('signs out and redirects to login', async () => {
    render(<SignOutButton />);
    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }));

    await waitFor(() => {
      expect(signOut).toHaveBeenCalledTimes(1);
      expect(replace).toHaveBeenCalledWith('/login');
      expect(refresh).toHaveBeenCalledTimes(1);
    });
  });

  it('shows the sign-out error and does not redirect', async () => {
    signOut.mockResolvedValue({ error: new Error('Auth service unavailable') });
    render(<SignOutButton />);
    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Auth service unavailable');
    expect(replace).not.toHaveBeenCalled();
  });
});
