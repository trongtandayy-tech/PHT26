// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));

import OnboardingWizard from '../components/OnboardingWizard';
import { generateExpertPlan } from '../lib/expertCalculator';

const PLAN = generateExpertPlan({
  age: 30, sex: 'male', weightKg: 80, heightCm: 180, goal: 'bulk', sessionsPerWeek: 4,
  activityLevel: 'light', experience: 'beginner',
});

/** Điền đủ form qua 3 bước và tick 2 ô xác nhận; trả về nút "Khởi tạo phác đồ". */
function fillEverything() {
  fireEvent.change(screen.getByPlaceholderText('25'), { target: { value: '30' } });
  fireEvent.change(screen.getByPlaceholderText('70'), { target: { value: '80' } });
  fireEvent.change(screen.getByPlaceholderText('170'), { target: { value: '180' } });
  fireEvent.click(screen.getByRole('button', { name: /Tiếp theo/ }));
  fireEvent.click(screen.getByRole('button', { name: /Tăng cơ/ }));
  fireEvent.click(screen.getByRole('button', { name: '4 buổi' }));
  fireEvent.click(screen.getByRole('button', { name: /Tiếp theo/ }));
  for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box);
  return screen.getByRole('button', { name: /Khởi tạo phác đồ/ });
}

describe('OnboardingWizard — chống double-submit', () => {
  beforeEach(() => {
    push.mockReset();
    window.history.replaceState({}, '', '/onboarding');
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('nút bị khóa cho đến khi đủ độ đầy đủ thông tin VÀ tick cả hai xác nhận', () => {
    render(<OnboardingWizard />);
    fireEvent.change(screen.getByPlaceholderText('25'), { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: /Lối sống/ }));
    expect((screen.getByRole('button', { name: /Khởi tạo phác đồ/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('bấm 3 lần liên tiếp (đồng bộ) ⇒ chỉ gửi ĐÚNG 1 request; nút disabled + "Đang khởi tạo…"', async () => {
    let resolveFetch!: (r: Response) => void;
    const fetchMock = vi.fn(() => new Promise<Response>((res) => (resolveFetch = res)));
    vi.stubGlobal('fetch', fetchMock);

    render(<OnboardingWizard />);
    const submit = fillEverything();
    expect((submit as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(submit);
    fireEvent.click(submit);
    fireEvent.click(submit);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    await waitFor(() => expect((screen.getByRole('button', { name: /Đang khởi tạo/ }) as HTMLButtonElement).disabled).toBe(true));
    // toàn bộ form bị khóa trong lúc chờ
    expect((screen.getByRole('button', { name: /Quay lại/ }) as HTMLButtonElement).disabled).toBe(true);

    resolveFetch(new Response(JSON.stringify({ plan: PLAN }), { status: 200 }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/dashboard'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('gửi đúng hồ sơ + consent + screening; sau khi thành công vẫn giữ khóa trong lúc chuyển trang', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ plan: PLAN }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    render(<OnboardingWizard />);
    fireEvent.click(fillEverything());

    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/plan');
    const body = JSON.parse(init.body as string);
    expect(body.consent).toBe(true);
    expect(body.screening).toBe(true);
    expect(body.profile).toMatchObject({ age: '30', weightKg: '80', heightCm: '180', goal: 'bulk', sessionsPerWeek: '4' });
    expect((screen.getByRole('button', { name: /Đang khởi tạo/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('lỗi từ server ⇒ mở khóa lại, hiện thông báo + mã yêu cầu; bấm lại gửi được lần nữa', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Cơ sở dữ liệu chưa được cài đặt đúng.', requestId: 'abc12345' }), { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ plan: PLAN }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    render(<OnboardingWizard />);
    const submit = fillEverything();
    fireEvent.click(submit);

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('chưa được cài đặt'));
    expect(screen.getByRole('alert').textContent).toContain('abc12345');
    const again = screen.getByRole('button', { name: /Khởi tạo phác đồ/ }) as HTMLButtonElement;
    expect(again.disabled).toBe(false);

    fireEvent.click(again);
    await waitFor(() => expect(push).toHaveBeenCalledWith('/dashboard'));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('lỗi validate (400 + issues) ⇒ hiển thị nội dung từng trường', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ error: 'Dữ liệu không hợp lệ.', issues: [{ field: 'profile.age', message: 'Tuổi phải nằm trong khoảng 18 – 100' }] }), { status: 400 }),
      ),
    );
    render(<OnboardingWizard />);
    fireEvent.click(fillEverything());
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Tuổi phải nằm trong khoảng 18'));
  });

  it('mất mạng (fetch ném lỗi) ⇒ mở khóa lại, không treo nút', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    render(<OnboardingWizard />);
    fireEvent.click(fillEverything());
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect((screen.getByRole('button', { name: /Khởi tạo phác đồ/ }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('sau khi tạo lại kế hoạch từ mục lịch tập thì quay về lịch mới', async () => {
    window.history.replaceState({}, '', '/onboarding?returnTo=training');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ plan: PLAN }), { status: 200 })));
    render(<OnboardingWizard />);
    fireEvent.click(fillEverything());

    await waitFor(() => expect(push).toHaveBeenCalledWith('/training'));
  });
});
