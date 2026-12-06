/**
 * lib/ai/provider.ts — gọi Gemini, OpenAI hoặc OpenRouter bằng fetch (không cần SDK).
 * Chỉ chạy ở server (`server-only`): khóa API không bao giờ vào bundle trình duyệt.
 *
 * Chọn nhà cung cấp:
 *   - AI_PROVIDER=gemini|openai|openrouter (tùy chọn). Nếu đặt, khóa tương ứng là bắt buộc.
 *   - Nếu không đặt: ưu tiên Gemini, tiếp theo OpenAI rồi OpenRouter.
 * OpenRouter luôn dùng router miễn phí openrouter/free; không cho phép ghi đè model để tránh chọn nhầm model trả phí.
 * Tên model đổi thường xuyên nên cấu hình được: GEMINI_MODEL, OPENAI_MODEL.
 */
import 'server-only';
import type { ChatMessage } from '../chatSchema';

export type AiProviderName = 'gemini' | 'openai' | 'openrouter';

export interface AiConfig {
  provider: AiProviderName;
  apiKey: string;
  model: string;
}

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash';
export const DEFAULT_OPENAI_MODEL = 'gpt-4.1-mini';
export const OPENROUTER_FREE_MODEL = 'openrouter/free';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const MAX_OUTPUT_TOKENS = 2048; // dư địa cho model có "thinking" (token suy luận tính vào hạn mức này)
const TEMPERATURE = 0.6;
/** Chỉ cho phép ký tự an toàn trong tên model (tên model được nối vào URL của Gemini). */
const MODEL_NAME = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/;

export class AiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiConfigError';
  }
}

export type AiErrorKind =
  | 'rate_limited' // 429
  | 'auth' // 401/403: khóa sai/hết hạn
  | 'bad_request' // 400/404/422: thường do tên model sai
  | 'unavailable' // 5xx / JSON lỗi
  | 'network' // không kết nối được
  | 'timeout'
  | 'blocked' // bị bộ lọc an toàn của nhà cung cấp chặn
  | 'empty'; // không có nội dung trả về

export class AiProviderError extends Error {
  constructor(
    public kind: AiErrorKind,
    /** Chi tiết kỹ thuật đã loại bỏ khóa API; chỉ dùng để log/dev. */
    public devHint?: string,
  ) {
    super(`AI provider error: ${kind}`);
    this.name = 'AiProviderError';
  }
}

type Env = Record<string, string | undefined>;
const clean = (v: string | undefined) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined);
const isAiProviderName = (value: string): value is AiProviderName =>
  value === 'gemini' || value === 'openai' || value === 'openrouter';

export function resolveAiConfig(env: Env = process.env): AiConfig {
  const gemini = clean(env.GEMINI_API_KEY);
  const openai = clean(env.OPENAI_API_KEY);
  const openrouter = clean(env.OPENROUTER_API_KEY);
  const requested = clean(env.AI_PROVIDER)?.toLowerCase();

  let provider: AiProviderName;
  if (requested) {
    if (!isAiProviderName(requested)) {
      throw new AiConfigError(`AI_PROVIDER không hợp lệ: "${requested}" (chỉ nhận gemini, openai hoặc openrouter)`);
    }
    provider = requested;
    if (provider === 'gemini' && !gemini) throw new AiConfigError('AI_PROVIDER=gemini nhưng thiếu GEMINI_API_KEY');
    if (provider === 'openai' && !openai) throw new AiConfigError('AI_PROVIDER=openai nhưng thiếu OPENAI_API_KEY');
    if (provider === 'openrouter' && !openrouter) throw new AiConfigError('AI_PROVIDER=openrouter nhưng thiếu OPENROUTER_API_KEY');
  } else if (gemini) provider = 'gemini';
  else if (openai) provider = 'openai';
  else if (openrouter) provider = 'openrouter';
  else throw new AiConfigError('Chưa cấu hình GEMINI_API_KEY, OPENAI_API_KEY hoặc OPENROUTER_API_KEY');

  const model =
    provider === 'gemini'
      ? clean(env.GEMINI_MODEL) ?? DEFAULT_GEMINI_MODEL
      : provider === 'openai'
        ? clean(env.OPENAI_MODEL) ?? DEFAULT_OPENAI_MODEL
        : OPENROUTER_FREE_MODEL;
  if (provider !== 'openrouter' && !MODEL_NAME.test(model)) {
    throw new AiConfigError(`Tên model không hợp lệ: "${model.slice(0, 40)}"`);
  }

  const apiKey = provider === 'gemini' ? gemini : provider === 'openai' ? openai : openrouter;
  if (!apiKey) throw new AiConfigError(`Thiếu API key cho nhà cung cấp ${provider}`);
  return { provider, apiKey, model };
}

/** Model suy luận của OpenAI (o-series, gpt-5…) không nhận `temperature`. */
export const isOpenAiReasoningModel = (model: string) => /^(o\d|gpt-5)/i.test(model);

function redact(text: string, apiKey: string): string {
  return (apiKey ? text.split(apiKey).join('[REDACTED]') : text).slice(0, 240);
}

function kindFromStatus(status: number): AiErrorKind {
  if (status === 429) return 'rate_limited';
  if (status === 401 || status === 403) return 'auth';
  if (status === 408 || status === 504) return 'timeout';
  if (status >= 400 && status < 500) return 'bad_request';
  return 'unavailable';
}

export interface GenerateArgs {
  config: AiConfig;
  system: string;
  messages: ChatMessage[];
  signal?: AbortSignal;
  /** Chỉ để test. */
  fetchImpl?: typeof fetch;
}

interface GeminiResponse {
  promptFeedback?: { blockReason?: string };
  candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[];
}
interface OpenAiResponse {
  choices?: { finish_reason?: string; message?: { content?: string | null; refusal?: string | null } }[];
}

const GEMINI_BLOCKED = new Set(['SAFETY', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII', 'IMAGE_SAFETY', 'RECITATION']);

export async function generateReply({ config, system, messages, signal, fetchImpl }: GenerateArgs): Promise<string> {
  const doFetch = fetchImpl ?? fetch;
  const { provider, apiKey, model } = config;

  let url: string;
  let headers: Record<string, string>;
  let body: unknown;

  if (provider === 'gemini') {
    url = `${GEMINI_BASE}/${encodeURIComponent(model)}:generateContent`;
    headers = { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }; // khóa nằm trong header, không nằm trong URL
    body = {
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
      generationConfig: { temperature: TEMPERATURE, maxOutputTokens: MAX_OUTPUT_TOKENS },
    };
  } else {
    url = provider === 'openai' ? OPENAI_URL : OPENROUTER_URL;
    headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` };
    const apiMessages = [{ role: 'system', content: system }, ...messages.map((m) => ({ role: m.role, content: m.content }))];
    body = provider === 'openrouter'
      ? { model, messages: apiMessages, max_tokens: MAX_OUTPUT_TOKENS, stream: false }
      : {
          model,
          messages: apiMessages,
          max_completion_tokens: MAX_OUTPUT_TOKENS,
          ...(isOpenAiReasoningModel(model) ? {} : { temperature: TEMPERATURE }),
        };
  }

  let res: Response;
  try {
    res = await doFetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal });
  } catch (e) {
    if (e instanceof Error && (e.name === 'AbortError' || e.name === 'TimeoutError')) {
      throw new AiProviderError('timeout', e.message);
    }
    throw new AiProviderError('network', redact(e instanceof Error ? e.message : String(e), apiKey));
  }

  if (!res.ok) {
    let upstream = '';
    try {
      const j = (await res.json()) as { error?: { message?: string } };
      upstream = j?.error?.message ?? '';
    } catch {
      /* thân phản hồi không phải JSON */
    }
    throw new AiProviderError(kindFromStatus(res.status), redact(`HTTP ${res.status}${upstream ? `: ${upstream}` : ''}`, apiKey));
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new AiProviderError('unavailable', 'Phản hồi của nhà cung cấp không phải JSON');
  }

  if (provider === 'gemini') {
    const g = data as GeminiResponse;
    if (g.promptFeedback?.blockReason) throw new AiProviderError('blocked', `promptFeedback: ${g.promptFeedback.blockReason}`);
    const cand = g.candidates?.[0];
    const text = (cand?.content?.parts ?? []).map((p) => p.text ?? '').join('').trim();
    if (text) return text;
    if (cand?.finishReason && GEMINI_BLOCKED.has(cand.finishReason)) throw new AiProviderError('blocked', `finishReason: ${cand.finishReason}`);
    throw new AiProviderError('empty', `finishReason: ${cand?.finishReason ?? 'không có candidate'}`);
  }

  const o = data as OpenAiResponse;
  const choice = o.choices?.[0];
  if (choice?.message?.refusal || choice?.finish_reason === 'content_filter') {
    throw new AiProviderError('blocked', choice?.finish_reason === 'content_filter' ? 'content_filter' : 'refusal');
  }
  const text = (choice?.message?.content ?? '').trim();
  if (text) return text;
  throw new AiProviderError('empty', `finish_reason: ${choice?.finish_reason ?? 'không có choice'}`);
}
