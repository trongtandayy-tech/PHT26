// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const navigation = vi.hoisted(() => ({
  pathname: '/training',
  push: vi.fn(),
  back: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => navigation.pathname,
  useRouter: () => ({ push: navigation.push, back: navigation.back }),
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
vi.mock('next/image', () => ({
  default: ({ alt, ...rest }: { alt: string }) => <img alt={alt} {...rest} />,
}));
vi.mock('@/components/SignOutButton', () => ({ default: () => <button type="button">Đăng xuất</button> }));

import WorkspaceTabsShell from '../components/WorkspaceTabsShell';

describe('WorkspaceTabsShell', () => {
  beforeEach(() => {
    navigation.pathname = '/training';
    navigation.push.mockReset();
    navigation.back.mockReset();
    sessionStorage.clear();
  });
  afterEach(cleanup);

  it('keeps pages in reopenable tabs and closes the active tab to the previous open section', async () => {
    sessionStorage.setItem('expert-fit-open-tabs', JSON.stringify(['dashboard', 'training']));
    render(<WorkspaceTabsShell><p>Nội dung mục</p></WorkspaceTabsShell>);

    const closeTraining = await screen.findByRole('button', { name: 'Đóng tab Lịch tập' });
    expect(screen.getByRole('link', { name: 'Dinh dưỡng' }).getAttribute('href')).toBe('/nutrition');
    fireEvent.click(closeTraining);

    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/dashboard'));
    expect(JSON.parse(sessionStorage.getItem('expert-fit-open-tabs') ?? '[]')).toEqual(['dashboard']);
  });

  it('provides home and back navigation on each workspace section', async () => {
    render(<WorkspaceTabsShell><p>Nội dung mục</p></WorkspaceTabsShell>);
    expect((await screen.findByRole('link', { name: 'Trang chủ' })).getAttribute('href')).toBe('/');
    expect(screen.getByRole('link', { name: 'PHT Sống Khỏe - Trang chủ' }).querySelector('img')?.getAttribute('src')).toBe('/brand/pht-mascot.png');
    expect(document.querySelector('.pht-workspace')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Quay lại/ }));
    expect(navigation.push).toHaveBeenCalledWith('/');
  });
});
