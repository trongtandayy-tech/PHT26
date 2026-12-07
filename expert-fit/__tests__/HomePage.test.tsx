// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import HomePage from '../app/page';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
vi.mock('next/image', () => ({
  default: ({ alt, ...rest }: { alt: string }) => <img alt={alt} {...rest} />,
}));

describe('public home page', () => {
  it('offers a clear entry into the personal workspace and feature sections', () => {
    render(<HomePage />);
    expect(screen.getByRole('heading', { name: /Khỏe hơn mỗi ngày/ })).toBeTruthy();
    expect(document.querySelector('img')?.getAttribute('src')).toBe('/brand/pht-mascot.png');
    expect(screen.getByRole('link', { name: 'Vào khu vực cá nhân' }).getAttribute('href')).toBe('/dashboard');
    expect(screen.getByRole('link', { name: 'Lịch tập' }).getAttribute('href')).toBe('/training');
    expect(screen.queryByRole('link', { name: /đăng nhập/i })).toBeNull();
  });
});
