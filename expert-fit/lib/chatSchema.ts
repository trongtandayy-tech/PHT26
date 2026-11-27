/**
 * chatSchema.ts — validate payload gửi lên /api/chat bằng Zod.
 */
import { z } from 'zod';
import type { FieldIssue } from './planSchema';

export const MAX_MESSAGES = 20;
export const MAX_MESSAGE_CHARS = 1500;
export const MAX_TOTAL_CHARS = 12_000;

export type ChatRole = 'user' | 'assistant';
export interface ChatMessage {
  role: ChatRole;
  content: string;
}

const messageSchema = z.strictObject({
  role: z.enum(['user', 'assistant'], { error: 'Vai trò tin nhắn không hợp lệ' }),
  content: z
    .string({ error: 'Nội dung tin nhắn phải là chuỗi' })
    .trim()
    .min(1, 'Tin nhắn không được để trống')
    .max(MAX_MESSAGE_CHARS, `Mỗi tin nhắn tối đa ${MAX_MESSAGE_CHARS} ký tự`),
});

export const chatRequestSchema = z.strictObject({
  messages: z
    .array(messageSchema, { error: 'messages phải là một mảng' })
    .min(1, 'Cần ít nhất một tin nhắn')
    .max(MAX_MESSAGES, `Tối đa ${MAX_MESSAGES} tin nhắn mỗi lần gửi`)
    .refine((m) => m[m.length - 1]?.role === 'user', 'Tin nhắn cuối cùng phải là của người dùng')
    .refine(
      (m) => m.reduce((sum, x) => sum + x.content.length, 0) <= MAX_TOTAL_CHARS,
      `Tổng độ dài hội thoại tối đa ${MAX_TOTAL_CHARS} ký tự`,
    ),
  // Hình dạng của planData được kiểm tra riêng bằng parseExpertPlan (lib/planGuard.ts)
  planData: z.unknown().refine((v) => v !== undefined, 'Thiếu planData'),
});

export type ChatParseResult =
  | { ok: true; messages: ChatMessage[]; planData: unknown }
  | { ok: false; issues: FieldIssue[] };

export function parseChatRequest(body: unknown): ChatParseResult {
  const r = chatRequestSchema.safeParse(body);
  if (r.success) return { ok: true, messages: r.data.messages, planData: r.data.planData };
  return {
    ok: false,
    issues: r.error.issues.map((i) => ({
      field: i.path.join('.') || '(root)',
      message: i.code === 'unrecognized_keys' ? `Trường không được phép: ${i.keys.join(', ')}` : i.message,
    })),
  };
}

/**
 * Chuẩn hóa hội thoại cho nhà cung cấp AI: bỏ các tin của trợ lý đứng đầu (phải bắt đầu bằng user)
 * và gộp các tin liên tiếp cùng vai trò (Gemini yêu cầu luân phiên user/model).
 */
export function normalizeConversation(messages: ChatMessage[]): ChatMessage[] {
  const out: ChatMessage[] = [];
  for (const m of messages) {
    if (out.length === 0 && m.role !== 'user') continue;
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content += `\n\n${m.content}`;
    else out.push({ role: m.role, content: m.content });
  }
  return out;
}
