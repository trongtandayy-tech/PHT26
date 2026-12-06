'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import type { ExpertPlan } from '@/lib/expertCalculator';

export const COACH_ACK_KEY = 'expert-fit:coach-ai-ack-v2';

const MAX_INPUT_CHARS = 1000; // nhỏ hơn giới hạn 1500 của server
const MAX_HISTORY = 12; // số tin gần nhất gửi lên mỗi lần
const REQUEST_TIMEOUT_MS = 60_000;
const SUGGESTIONS = [
  'Hôm nay mình nên ăn gì để đủ protein?',
  'Mình bị mỏi cơ, có nên tập tiếp không?',
  'Làm sao tăng tải đúng cách?',
];

interface UiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

interface ChatApiPayload {
  reply?: string;
  error?: string;
  detail?: string;
  requestId?: string;
  issues?: { field: string; message: string }[];
}

let counter = 0;
const nextId = () => `m${Date.now().toString(36)}${(counter++).toString(36)}`;

function describeError(status: number, p: ChatApiPayload): string {
  if (status === 401) return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.';
  if (p.issues?.length) return p.issues.map((i) => i.message).join('. ') + '.';
  const base = p.error ?? 'Không gửi được tin nhắn, vui lòng thử lại.';
  const extra = [p.detail && `chi tiết: ${p.detail}`, p.requestId && `mã: ${p.requestId}`].filter(Boolean).join('; ');
  return extra ? `${base} (${extra})` : base;
}

function readAck(): boolean {
  try {
    return window.localStorage.getItem(COACH_ACK_KEY) === '1';
  } catch {
    return false;
  }
}
function writeAck() {
  try {
    window.localStorage.setItem(COACH_ACK_KEY, '1');
  } catch {
    /* trình duyệt chặn lưu trữ: chỉ nhớ trong phiên hiện tại */
  }
}

const ChatIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.6 8.6 0 0 1-3.6-.8L3 21l1.9-5.1A8.4 8.4 0 1 1 21 11.5Z" />
  </svg>
);
const CloseIcon = ({ className = 'h-6 w-6' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
const SendIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z" />
  </svg>
);

export default function CoachChatbot({ planData }: { planData: ExpertPlan }) {
  const [open, setOpen] = useState(false);
  const [acked, setAcked] = useState(false);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inFlight = useRef(false); // khóa đồng bộ chống gửi trùng
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const titleId = useId();

  // Đọc trạng thái đồng ý sau khi mount (tránh lệch hydration)
  useEffect(() => setAcked(readAck()), []);

  // Hủy request đang chờ khi rời trang
  useEffect(() => () => abortRef.current?.abort(), []);

  // Tự cuộn xuống cuối khi có tin mới
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (typeof el.scrollTo === 'function') el.scrollTo({ top: el.scrollHeight, behavior: reduce ? 'auto' : 'smooth' });
    else el.scrollTop = el.scrollHeight;
  }, [messages, isLoading, error, open]);

  // Mở khung thì đưa con trỏ vào ô nhập
  useEffect(() => {
    if (open && acked) inputRef.current?.focus();
  }, [open, acked]);

  const close = useCallback(() => {
    setOpen(false);
    toggleRef.current?.focus();
  }, []);

  const request = useCallback(
    async (history: UiMessage[]) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setIsLoading(true);
      setError(null);

      const controller = new AbortController();
      abortRef.current = controller;
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: history.slice(-MAX_HISTORY).map(({ role, content }) => ({ role, content })),
            planData,
          }),
          signal: controller.signal,
        });
        const payload = (await res.json().catch(() => ({}))) as ChatApiPayload;
        if (!res.ok || typeof payload.reply !== 'string') throw new Error(describeError(res.status, payload));
        setMessages((prev) => [...prev, { id: nextId(), role: 'assistant', content: payload.reply as string }]);
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') {
          setError('Trợ lý phản hồi quá chậm. Hãy kiểm tra kết nối rồi thử lại.');
        } else {
          setError(e instanceof Error ? e.message : 'Không gửi được tin nhắn, vui lòng thử lại.');
        }
      } finally {
        clearTimeout(timer);
        inFlight.current = false;
        setIsLoading(false);
      }
    },
    [planData],
  );

  const send = useCallback(
    (raw: string) => {
      const text = raw.trim();
      if (!text || inFlight.current || !acked) return;
      const userMsg: UiMessage = { id: nextId(), role: 'user', content: text.slice(0, MAX_INPUT_CHARS) };
      const history = [...messages, userMsg];
      setMessages(history);
      setInput('');
      void request(history);
    },
    [acked, messages, request],
  );

  const retry = useCallback(() => {
    if (messages.length > 0 && messages[messages.length - 1].role === 'user') void request(messages);
  }, [messages, request]);

  const reset = useCallback(() => {
    if (inFlight.current) return;
    setMessages([]);
    setError(null);
    setInput('');
    inputRef.current?.focus();
  }, []);

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter gửi; Shift+Enter xuống dòng; không gửi khi đang gõ dấu tiếng Việt bằng IME (Telex/VNI)
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      send(input);
    }
  };

  const canSend = input.trim().length > 0 && !isLoading && acked;
  const lastIsUser = messages.length > 0 && messages[messages.length - 1].role === 'user';

  return (
    <>
      {open && (
        <section
          id={panelId}
          role="dialog"
          aria-labelledby={titleId}
          onKeyDown={(e) => e.key === 'Escape' && close()}
          className="coach-pop coach-panel fixed z-50 flex flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 text-zinc-100 shadow-2xl shadow-black/50"
        >
          <header className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-900/80 px-4 py-3">
            <div className="min-w-0">
              <h2 id={titleId} className="truncate text-sm font-semibold text-zinc-100">
                <span className="mr-2 inline-block h-2 w-2 rounded-full bg-yellow-400 align-middle" aria-hidden="true" />
                Huấn luyện viên AI
              </h2>
              <p className="truncate text-xs text-zinc-500">Tư vấn dựa trên phác đồ của bạn</p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={reset}
                  disabled={isLoading}
                  className="rounded-md px-2 py-1 text-xs text-zinc-400 transition hover:bg-zinc-800 hover:text-yellow-300 disabled:opacity-40"
                >
                  Mới
                </button>
              )}
              <button
                type="button"
                onClick={close}
                aria-label="Đóng khung chat"
                className="rounded-md p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/60"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
          </header>

          {!acked ? (
            <div className="flex min-h-0 flex-1 flex-col justify-center gap-4 overflow-y-auto p-5 text-sm text-zinc-300">
              <p>
                Để trả lời, tin nhắn của bạn cùng các thông số trong phác đồ (cân nặng, calo, macro, lịch tập) sẽ được gửi tới
                nhà cung cấp AI bên thứ ba (Google Gemini, OpenAI hoặc OpenRouter Free). Với OpenRouter, mô hình miễn phí được chọn tự động
                nên nhà cung cấp xử lý cuối cùng có thể thay đổi. Cuộc trò chuyện không được lưu trong hệ thống của chúng tôi.
              </p>
              <p className="text-xs text-zinc-500">
                Trợ lý có thể trả lời sai và không thay thế bác sĩ.{' '}
                <Link href="/privacy" className="text-yellow-300 underline underline-offset-2">
                  Chính sách quyền riêng tư
                </Link>
              </p>
              <button
                type="button"
                onClick={() => {
                  writeAck();
                  setAcked(true);
                }}
                className="rounded-lg bg-yellow-400 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-yellow-300 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-200"
              >
                Tôi hiểu, bắt đầu trò chuyện
              </button>
            </div>
          ) : (
            <>
              <div
                ref={scrollRef}
                role="log"
                aria-live="polite"
                aria-label="Lịch sử trò chuyện"
                className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-4"
              >
                <div className="max-w-[88%] self-start rounded-2xl rounded-bl-sm bg-zinc-800 px-3.5 py-2.5 text-sm leading-relaxed text-zinc-100">
                  <span className="sr-only">Trợ lý: </span>
                  Chào bạn! Mình là PT AI của Expert-Fit. Mình đã nắm phác đồ của bạn (
                  {planData.energy.targetKcal} kcal/ngày, {planData.training.splitName}). Bạn muốn hỏi gì hôm nay?
                </div>

                {messages.length === 0 && (
                  <ul className="flex flex-wrap gap-2" aria-label="Gợi ý câu hỏi">
                    {SUGGESTIONS.map((s) => (
                      <li key={s}>
                        <button
                          type="button"
                          onClick={() => send(s)}
                          disabled={isLoading}
                          className="rounded-full border border-zinc-700 px-3 py-1.5 text-left text-xs text-zinc-300 transition hover:border-yellow-400 hover:text-yellow-300 disabled:opacity-50"
                        >
                          {s}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {messages.map((m) =>
                  m.role === 'user' ? (
                    <div
                      key={m.id}
                      data-role="user"
                      className="max-w-[88%] self-end whitespace-pre-wrap break-words rounded-2xl rounded-br-sm bg-yellow-400 px-3.5 py-2.5 text-sm leading-relaxed text-zinc-950"
                    >
                      <span className="sr-only">Bạn: </span>
                      {m.content}
                    </div>
                  ) : (
                    <div
                      key={m.id}
                      data-role="assistant"
                      className="max-w-[88%] self-start whitespace-pre-wrap break-words rounded-2xl rounded-bl-sm bg-zinc-800 px-3.5 py-2.5 text-sm leading-relaxed text-zinc-100"
                    >
                      <span className="sr-only">Trợ lý: </span>
                      {m.content}
                    </div>
                  ),
                )}

                {isLoading && (
                  <div role="status" className="flex w-fit items-center gap-1 self-start rounded-2xl rounded-bl-sm bg-zinc-800 px-4 py-3">
                    <span className="sr-only">Trợ lý đang trả lời…</span>
                    {[0, 150, 300].map((delay) => (
                      <span
                        key={delay}
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-yellow-400 motion-safe:animate-bounce"
                        style={{ animationDelay: `${delay}ms` }}
                      />
                    ))}
                  </div>
                )}

                {error && (
                  <div role="alert" className="rounded-xl border border-red-900 bg-red-950/60 px-3 py-2 text-xs text-red-200">
                    <p>{error}</p>
                    {lastIsUser && !isLoading && (
                      <button type="button" onClick={retry} className="mt-1.5 font-medium text-yellow-300 underline underline-offset-2">
                        Gửi lại
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="shrink-0 border-t border-zinc-800 bg-zinc-900/60 p-3">
                <div className="flex items-end gap-2">
                  <textarea
                    ref={inputRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={onKeyDown}
                    rows={2}
                    maxLength={MAX_INPUT_CHARS}
                    placeholder="Nhập câu hỏi… (Enter để gửi)"
                    aria-label="Nhập câu hỏi cho huấn luyện viên"
                    className="max-h-28 min-h-[2.75rem] flex-1 resize-none rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-yellow-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/40"
                  />
                  <button
                    type="button"
                    onClick={() => send(input)}
                    disabled={!canSend}
                    aria-label="Gửi tin nhắn"
                    aria-busy={isLoading}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-yellow-400 text-zinc-950 transition hover:bg-yellow-300 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-200 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500"
                  >
                    <SendIcon />
                  </button>
                </div>
                <p className="mt-1.5 text-[10px] leading-tight text-zinc-600">
                  AI có thể sai và không thay thế bác sĩ. Nếu đau nhói, chóng mặt hay khó thở, hãy dừng tập và đi khám.
                </p>
              </div>
            </>
          )}
        </section>
      )}

      <button
        ref={toggleRef}
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-label={open ? 'Đóng trợ lý huấn luyện viên AI' : 'Mở trợ lý huấn luyện viên AI'}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className="coach-launcher fixed z-50 flex h-14 w-14 items-center justify-center rounded-full bg-yellow-400 text-zinc-950 shadow-lg shadow-yellow-400/20 transition duration-200 ease-out hover:scale-105 hover:bg-yellow-300 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-200 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 motion-reduce:transition-none motion-reduce:hover:scale-100 sm:h-14 sm:w-auto sm:gap-2 sm:px-4"
      >
        {open ? <CloseIcon className="h-5 w-5" /> : <ChatIcon />}
        <span className="hidden text-sm font-semibold sm:inline">{open ? 'Đóng chat' : 'Hỏi HLV AI'}</span>
      </button>
    </>
  );
}
