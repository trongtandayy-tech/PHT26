// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));

import CoachChatbot, { COACH_ACK_KEY } from '../components/CoachChatbot';
import { generateExpertPlan } from '../lib/expertCalculator';

const PLAN = generateExpertPlan({
  age: 28, sex: 'male', weightKg: 78, heightCm: 178, goal: 'bulk', sessionsPerWeek: 4,
  activityLevel: 'light', experience: 'intermediate',
});
const ok = (reply: string) => new Response(JSON.stringify({ reply, requestId: 'req12345' }), { status: 200 });

const toggle = () => screen.getByRole('button', { name: /trợ lý huấn luyện viên AI/ });
const box = () => screen.getByLabelText('Nhập câu hỏi cho huấn luyện viên') as HTMLTextAreaElement;
function openChat({ acked = true } = {}) {
  if (acked) localStorage.setItem(COACH_ACK_KEY, '1');
  render(<CoachChatbot planData={PLAN} />);
  fireEvent.click(toggle());
}
const type = (text: string) => fireEvent.change(box(), { target: { value: text } });
const enter = (init: KeyboardEventInit = {}) => fireEvent.keyDown(box(), { key: 'Enter', ...init });

describe('CoachChatbot — khung nổi', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  describe('nút nổi và cửa sổ', () => {
    it('nút cố định góc dưới bên phải: fixed bottom-6 right-6 z-50, tông vàng, có hiệu ứng phản hồi', () => {
      render(<CoachChatbot planData={PLAN} />);
      const cls = toggle().className;
      for (const c of ['fixed', 'bottom-6', 'right-6', 'z-50', 'bg-yellow-400', 'hover:scale-105', 'active:scale-95', 'transition']) {
        expect(cls, c).toContain(c);
      }
      expect(toggle().getAttribute('aria-expanded')).toBe('false');
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('bấm nút mở khung chat 360px × 500px, giữ tông tối; bấm lại để đóng', () => {
      openChat();
      const dialog = screen.getByRole('dialog');
      expect(dialog.className).toContain('max-w-[360px]');
      expect(dialog.className).toContain('h-[min(500px,calc(100dvh-8rem))]');
      expect(dialog.className).toContain('bg-zinc-950');
      expect(dialog.className).toContain('fixed');
      expect(toggle().getAttribute('aria-expanded')).toBe('true');
      expect(screen.getByRole('heading', { name: /Huấn luyện viên AI/ })).toBeTruthy();
      fireEvent.click(toggle());
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('không tràn trên mobile: rộng tối đa viewport−2rem, cao tối đa viewport−8rem, nằm trên nút nổi', () => {
      openChat();
      const cls = screen.getByRole('dialog').className;
      expect(cls).toContain('w-[calc(100vw-2rem)]');
      expect(cls).toContain('calc(100dvh-8rem)');
      expect(cls).toContain('bottom-24'); // 6rem: cao hơn nút (bottom-6 + h-14 = 5rem)
      expect(cls).toContain('z-50');
    });

    it('Escape đóng khung và trả focus về nút nổi', () => {
      openChat();
      fireEvent.keyDown(box(), { key: 'Escape' });
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.activeElement).toBe(toggle());
    });

    it('mở khung ⇒ con trỏ nằm sẵn trong ô nhập', () => {
      openChat();
      expect(document.activeElement).toBe(box());
    });
  });

  describe('đồng ý chia sẻ dữ liệu với nhà cung cấp AI', () => {
    it('lần đầu: hiện thông báo, CHƯA có ô nhập; bấm đồng ý mới dùng được và được nhớ', () => {
      openChat({ acked: false });
      expect(screen.getByText(/nhà cung cấp AI bên thứ ba/)).toBeTruthy();
      expect(screen.queryByLabelText('Nhập câu hỏi cho huấn luyện viên')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: /Tôi hiểu, bắt đầu/ }));
      expect(box()).toBeTruthy();
      expect(localStorage.getItem(COACH_ACK_KEY)).toBe('1');
    });
    it('đã đồng ý trước đó: vào thẳng khung chat', () => {
      openChat();
      expect(box()).toBeTruthy();
      expect(screen.queryByText(/nhà cung cấp AI bên thứ ba/)).toBeNull();
    });
  });

  describe('gửi tin bằng Enter / nút gửi', () => {
    it('lời chào dùng dữ liệu phác đồ; có gợi ý câu hỏi', () => {
      openChat();
      expect(screen.getByRole('log').textContent).toContain(`${PLAN.energy.targetKcal} kcal/ngày`);
      expect(screen.getByRole('list', { name: 'Gợi ý câu hỏi' })).toBeTruthy();
    });

    it('Enter gửi tới /api/chat kèm messages + planData; không gửi lời chào', async () => {
      const f = vi.fn(async () => ok('Ăn 150g ức gà.'));
      vi.stubGlobal('fetch', f);
      openChat();
      type('Hôm nay ăn gì?');
      enter();
      await screen.findByText('Ăn 150g ức gà.');
      expect(f).toHaveBeenCalledTimes(1);
      const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toBe('/api/chat');
      const body = JSON.parse(init.body as string);
      expect(body.messages).toEqual([{ role: 'user', content: 'Hôm nay ăn gì?' }]);
      expect(body.planData).toEqual(JSON.parse(JSON.stringify(PLAN)));
      expect(box().value).toBe('');
    });

    it('tin của User và AI khác màu rõ rệt (vàng/đen vs xám/trắng) và căn lệch hai bên', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => ok('Trả lời của AI')));
      openChat();
      type('Câu hỏi của tôi');
      enter();
      await screen.findByText('Trả lời của AI');
      const user = screen.getByText('Câu hỏi của tôi').closest('[data-role]') as HTMLElement;
      const ai = screen.getByText('Trả lời của AI').closest('[data-role]') as HTMLElement;
      expect(user.dataset.role).toBe('user');
      expect(user.className).toContain('bg-yellow-400');
      expect(user.className).toContain('self-end');
      expect(ai.dataset.role).toBe('assistant');
      expect(ai.className).toContain('bg-zinc-800');
      expect(ai.className).toContain('self-start');
    });

    it('nút gửi: tắt khi ô trống, bấm được khi có chữ', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => ok('ok')));
      openChat();
      const send = screen.getByRole('button', { name: 'Gửi tin nhắn' }) as HTMLButtonElement;
      expect(send.disabled).toBe(true);
      type('   ');
      expect(send.disabled).toBe(true);
      type('Xin chào');
      expect(send.disabled).toBe(false);
      fireEvent.click(send);
      await screen.findByText('ok');
    });

    it('Shift+Enter KHÔNG gửi (xuống dòng); ô trống/khoảng trắng không gửi', () => {
      const f = vi.fn(async () => ok('x'));
      vi.stubGlobal('fetch', f);
      openChat();
      type('dòng 1');
      enter({ shiftKey: true });
      expect(f).not.toHaveBeenCalled();
      type('   ');
      enter();
      expect(f).not.toHaveBeenCalled();
    });

    it('Enter khi đang gõ dấu tiếng Việt bằng IME (isComposing / keyCode 229) KHÔNG gửi', () => {
      const f = vi.fn(async () => ok('x'));
      vi.stubGlobal('fetch', f);
      openChat();
      type('xin chaof');
      enter({ isComposing: true });
      enter({ keyCode: 229 });
      expect(f).not.toHaveBeenCalled();
      expect(box().value).toBe('xin chaof');
    });

    it('ô nhập giới hạn 1000 ký tự', () => {
      openChat();
      expect(box().maxLength).toBe(1000);
    });

    it('bấm gợi ý sẽ gửi ngay câu đó', async () => {
      const f = vi.fn(async () => ok('Đây là gợi ý'));
      vi.stubGlobal('fetch', f);
      openChat();
      fireEvent.click(screen.getByRole('button', { name: /đủ protein/ }));
      await screen.findByText('Đây là gợi ý');
      expect(JSON.parse((f.mock.calls[0] as any)[1].body).messages[0].content).toContain('đủ protein');
      expect(screen.queryByRole('list', { name: 'Gợi ý câu hỏi' })).toBeNull();
    });

    it('hội thoại tiếp theo mang theo lịch sử; chỉ gửi tối đa 12 tin gần nhất', async () => {
      const f = vi.fn(async () => ok('trả lời'));
      vi.stubGlobal('fetch', f);
      openChat();
      for (let i = 1; i <= 8; i++) {
        type(`câu ${i}`);
        enter();
        await waitFor(() => expect(f).toHaveBeenCalledTimes(i));
        await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
      }
      const last = JSON.parse((f.mock.calls[7] as any)[1].body).messages as { role: string; content: string }[];
      expect(last.length).toBe(12);
      expect(last[last.length - 1]).toEqual({ role: 'user', content: 'câu 8' });
      expect(last.some((m) => m.role === 'assistant')).toBe(true);
    });

    it('nội dung AI hiển thị dạng văn bản thuần: không chạy HTML/script (XSS)', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => ok('<img src=x onerror=alert(1)> và <b>đậm</b>')));
      openChat();
      type('test');
      enter();
      await screen.findByText(/<img src=x/);
      expect(document.querySelector('img')).toBeNull();
      expect(document.querySelector('b')).toBeNull();
    });
  });

  describe('trạng thái loading và chống gửi trùng', () => {
    it('đang chờ: hiện chỉ báo "đang trả lời", nút gửi bị khóa; xong thì mở lại', async () => {
      let resolve!: (r: Response) => void;
      vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((r) => (resolve = r))));
      openChat();
      type('Hỏi gì đó');
      enter();
      const status = await screen.findByRole('status');
      expect(within(status).getByText(/đang trả lời/)).toBeTruthy();
      type('tin tiếp theo');
      const send = screen.getByRole('button', { name: 'Gửi tin nhắn' }) as HTMLButtonElement;
      expect(send.disabled).toBe(true);
      expect(send.getAttribute('aria-busy')).toBe('true');
      resolve(ok('Xong rồi'));
      await screen.findByText('Xong rồi');
      expect(screen.queryByRole('status')).toBeNull();
      expect((screen.getByRole('button', { name: 'Gửi tin nhắn' }) as HTMLButtonElement).disabled).toBe(false);
    });

    it('nhấn Enter / bấm gửi nhiều lần liên tiếp ⇒ chỉ MỘT request', async () => {
      let resolve!: (r: Response) => void;
      const f = vi.fn(() => new Promise<Response>((r) => (resolve = r)));
      vi.stubGlobal('fetch', f);
      openChat();
      type('Chỉ gửi một lần');
      enter();
      enter();
      enter();
      fireEvent.click(screen.getByRole('button', { name: 'Gửi tin nhắn' }));
      expect(f).toHaveBeenCalledTimes(1);
      resolve(ok('ok'));
      await screen.findByText('ok');
      expect(screen.getAllByText('Chỉ gửi một lần')).toHaveLength(1);
    });
  });

  describe('lỗi', () => {
    it('lỗi 429 từ server: hiện thông báo + mã yêu cầu; "Gửi lại" gửi lại KHÔNG nhân đôi tin của user', async () => {
      const f = vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Bạn gửi tin nhắn quá nhanh.', requestId: 'abc12345' }), { status: 429 }))
        .mockResolvedValueOnce(ok('Giờ thì được'));
      vi.stubGlobal('fetch', f);
      openChat();
      type('Câu hỏi quan trọng');
      enter();
      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toContain('quá nhanh');
      expect(alert.textContent).toContain('abc12345');
      fireEvent.click(within(alert).getByRole('button', { name: 'Gửi lại' }));
      await screen.findByText('Giờ thì được');
      expect(f).toHaveBeenCalledTimes(2);
      expect(screen.getAllByText('Câu hỏi quan trọng')).toHaveLength(1);
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('401 ⇒ nhắc đăng nhập lại', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'x' }), { status: 401 })));
      openChat();
      type('a');
      enter();
      expect((await screen.findByRole('alert')).textContent).toContain('đăng nhập lại');
    });

    it('mất mạng ⇒ báo lỗi và mở khóa lại', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
      openChat();
      type('a');
      enter();
      await screen.findByRole('alert');
      type('b');
      expect((screen.getByRole('button', { name: 'Gửi tin nhắn' }) as HTMLButtonElement).disabled).toBe(false);
    });

    it('trả về không phải JSON ⇒ vẫn báo lỗi gọn gàng, không treo', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>502</html>', { status: 502 })));
      openChat();
      type('a');
      enter();
      expect((await screen.findByRole('alert')).textContent).toContain('thử lại');
    });
  });

  it('nút "Mới" xóa hội thoại và quay về lời chào + gợi ý', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ok('trả lời')));
    openChat();
    type('hỏi');
    enter();
    await screen.findByText('trả lời');
    fireEvent.click(screen.getByRole('button', { name: 'Mới' }));
    expect(screen.queryByText('trả lời')).toBeNull();
    expect(screen.getByRole('list', { name: 'Gợi ý câu hỏi' })).toBeTruthy();
  });
});
