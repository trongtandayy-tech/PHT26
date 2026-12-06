// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const authState = vi.hoisted(() => ({
  session: { user: { id: 'user-1' } } as { user: { id: string } } | null,
  callback: null as ((event: string, session: { user: { id: string } } | null) => void) | null,
}));

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));

vi.mock('@/lib/supabaseClient', () => ({
  getSupabaseBrowserClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: authState.session }, error: null }),
      onAuthStateChange: (callback: typeof authState.callback) => {
        authState.callback = callback;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    },
  }),
}));

vi.mock('@/components/SignOutButton', () => ({
  default: () => <button>Đăng xuất</button>,
}));

import HomeNavigation from '../components/HomeNavigation';

describe('HomeNavigation', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
  });

  it('shows logout before the workout link for signed-in users', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
    authState.session = { user: { id: 'user-1' } };

    render(<HomeNavigation />);

    const logout = await screen.findByRole('button', { name: 'Đăng xuất' });
    const workout = screen.getByRole('link', { name: 'Lịch tập' });
    expect(logout.compareDocumentPosition(workout) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('hides logout for signed-out visitors', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
    authState.session = null;

    render(<HomeNavigation />);

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Đăng xuất' })).toBeNull());
    expect(screen.getByRole('link', { name: 'Lịch tập' })).toBeTruthy();
  });
});
