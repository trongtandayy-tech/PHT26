// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const h = vi.hoisted(() => ({ plan: null as unknown, rpc: vi.fn() }));

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
// Supabase giả: chỉ đủ các hàm mà Dashboard gọi
vi.mock('@/lib/supabaseClient', () => {
  const channel = { on: () => channel, subscribe: () => channel };
  return {
    getSupabaseBrowserClient: () => ({
      auth: { getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }) },
      from: (table: string) => {
        const chain = {
          select: () => chain,
          eq: () => chain,
          order: () => chain,
          limit: () => chain,
          maybeSingle: async () => ({
            data: table === 'expert_plans' ? h.plan ? { plan: h.plan } : null : null,
            error: null,
          }),
        };
        return chain;
      },
      channel: () => channel,
      removeChannel: vi.fn(),
      rpc: h.rpc,
    }),
  };
});

import ExpertDashboard from '../components/ExpertDashboard';
import { COACH_ACK_KEY } from '../components/CoachChatbot';
import { generateExpertPlan } from '../lib/expertCalculator';

const PLAN = JSON.parse(
  JSON.stringify(
    generateExpertPlan({ age: 30, sex: 'female', weightKg: 62, heightCm: 168, goal: 'maintain', sessionsPerWeek: 4, activityLevel: 'light', experience: 'beginner' }),
  ),
);

describe('ExpertDashboard + CoachChatbot', () => {
  beforeEach(() => {
    localStorage.setItem(COACH_ACK_KEY, '1');
    h.plan = PLAN;
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('hiện nút chat nổi và liên kết riêng tới lịch tập chi tiết', async () => {
    render(<ExpertDashboard />);
    const toggle = await screen.findByRole('button', { name: /Mở trợ lý huấn luyện viên AI/ });
    expect(toggle.className).toContain('coach-launcher');
    expect(toggle.className).toContain('fixed');
    expect(toggle.className).toContain('z-50');
    expect(screen.getByRole('link', { name: 'Mở lịch tập chi tiết' }).getAttribute('href')).toBe('/training');
    expect(screen.getByRole('button', { name: 'Tải PDF' })).toBeTruthy();
  });

  it('chừa khoảng trống cuối trang (pb-28) để nút nổi không che nút "Xóa dữ liệu" và chú thích', async () => {
    const { container } = render(<ExpertDashboard />);
    await screen.findByRole('button', { name: /Mở trợ lý/ });
    const main = container.querySelector('main') as HTMLElement;
    expect(main.className).toContain('pb-28');
    expect(screen.getByRole('button', { name: /Xóa toàn bộ dữ liệu/ })).toBeTruthy();
  });

  it('truyền ĐÚNG phác đồ hiện tại (planData) cho chatbot: tới /api/chat đúng nội dung', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ reply: 'Chào bạn nhé' }), { status: 200 }));
    vi.stubGlobal('fetch', f);
    render(<ExpertDashboard />);
    fireEvent.click(await screen.findByRole('button', { name: /Mở trợ lý/ }));
    // lời chào dùng calo của chính phác đồ này
    expect(screen.getByRole('log').textContent).toContain(`${PLAN.energy.targetKcal} kcal/ngày`);

    fireEvent.change(screen.getByLabelText('Nhập câu hỏi cho huấn luyện viên'), { target: { value: 'Xin chào' } });
    fireEvent.keyDown(screen.getByLabelText('Nhập câu hỏi cho huấn luyện viên'), { key: 'Enter' });
    await screen.findByText('Chào bạn nhé');

    const body = JSON.parse((f.mock.calls[0] as any)[1].body);
    expect(body.planData).toEqual(PLAN);
    expect(body.messages).toEqual([{ role: 'user', content: 'Xin chào' }]);
  });

  it('chưa có phác đồ ⇒ KHÔNG hiện chatbot (không có ngữ cảnh để tư vấn)', async () => {
    h.plan = null;
    const { container } = render(<ExpertDashboard />);
    await screen.findByText('Bạn chưa có phác đồ nào.');
    expect(screen.getByRole('heading', { name: /Bắt đầu hành trình khỏe mạnh/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Tạo kế hoạch cá nhân' })).toBeTruthy();
    expect(container.querySelector('video source')?.getAttribute('src')).toBe('/auth/running.mp4');
    expect(screen.queryByRole('button', { name: /trợ lý huấn luyện viên AI/ })).toBeNull();
  });

  it('phác đồ cũ/không đọc được ⇒ KHÔNG hiện chatbot', async () => {
    h.plan = { ...PLAN, version: 1 };
    render(<ExpertDashboard />);
    await waitFor(() => expect(screen.getByText(/phiên bản cũ/)).toBeTruthy());
    expect(screen.queryByRole('button', { name: /trợ lý huấn luyện viên AI/ })).toBeNull();
  });

});
