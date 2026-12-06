import { describe, expect, it, vi } from 'vitest';
import {
  AiConfigError, AiProviderError, DEFAULT_GEMINI_MODEL, DEFAULT_OPENAI_MODEL, OPENROUTER_FREE_MODEL,
  generateReply, isOpenAiReasoningModel, resolveAiConfig, type AiConfig,
} from '../lib/ai/provider';

const msgs = [
  { role: 'user' as const, content: 'Chào coach' },
  { role: 'assistant' as const, content: 'Chào bạn' },
  { role: 'user' as const, content: 'Tập chân thế nào?' },
];
const jsonRes = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const geminiCfg: AiConfig = { provider: 'gemini', apiKey: 'gem-SECRET-123', model: 'gemini-3.5-flash' };
const openaiCfg = (model = 'gpt-4.1-mini'): AiConfig => ({ provider: 'openai', apiKey: 'sk-SECRET-456', model });
const openrouterCfg: AiConfig = { provider: 'openrouter', apiKey: 'or-SECRET-789', model: OPENROUTER_FREE_MODEL };
const geminiOk = (text = 'Xin chào') => jsonRes({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] });
const openaiOk = (text = 'Xin chào') => jsonRes({ choices: [{ finish_reason: 'stop', message: { content: text } }] });

async function kindOf(p: Promise<unknown>): Promise<AiProviderError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(AiProviderError);
    return e as AiProviderError;
  }
  throw new Error('kỳ vọng lỗi nhưng không có');
}

describe('resolveAiConfig', () => {
  it('chỉ có khóa Gemini ⇒ gemini + model mặc định', () => {
    expect(resolveAiConfig({ GEMINI_API_KEY: 'k' })).toEqual({ provider: 'gemini', apiKey: 'k', model: DEFAULT_GEMINI_MODEL });
  });
  it('chỉ có khóa OpenAI ⇒ openai + model mặc định', () => {
    expect(resolveAiConfig({ OPENAI_API_KEY: 'k' })).toEqual({ provider: 'openai', apiKey: 'k', model: DEFAULT_OPENAI_MODEL });
  });
  it('chỉ có khóa OpenRouter ⇒ cố định router miễn phí', () => {
    expect(resolveAiConfig({ OPENROUTER_API_KEY: 'k' })).toEqual({
      provider: 'openrouter', apiKey: 'k', model: OPENROUTER_FREE_MODEL,
    });
  });
  it('OpenRouter Free không bị đổi sang model khác dù có env ghi đè', () => {
    expect(resolveAiConfig({ OPENROUTER_API_KEY: 'k', OPENROUTER_MODEL: 'provider/paid-model' }).model)
      .toBe(OPENROUTER_FREE_MODEL);
  });
  it('có cả hai và không đặt AI_PROVIDER ⇒ ưu tiên Gemini', () => {
    expect(resolveAiConfig({ GEMINI_API_KEY: 'g', OPENAI_API_KEY: 'o' }).provider).toBe('gemini');
  });
  it('AI_PROVIDER ép chọn nhà cung cấp (không phân biệt hoa thường)', () => {
    expect(resolveAiConfig({ GEMINI_API_KEY: 'g', OPENAI_API_KEY: 'o', AI_PROVIDER: 'OpenAI' }).provider).toBe('openai');
    expect(resolveAiConfig({ GEMINI_API_KEY: 'g', OPENROUTER_API_KEY: 'r', AI_PROVIDER: 'OpenRouter' }).provider).toBe('openrouter');
  });
  it('AI_PROVIDER trỏ tới nhà cung cấp thiếu khóa ⇒ lỗi rõ ràng', () => {
    expect(() => resolveAiConfig({ GEMINI_API_KEY: 'g', AI_PROVIDER: 'openai' })).toThrow(/thiếu OPENAI_API_KEY/);
    expect(() => resolveAiConfig({ OPENAI_API_KEY: 'o', AI_PROVIDER: 'gemini' })).toThrow(/thiếu GEMINI_API_KEY/);
    expect(() => resolveAiConfig({ GEMINI_API_KEY: 'g', AI_PROVIDER: 'openrouter' })).toThrow(/thiếu OPENROUTER_API_KEY/);
  });
  it('AI_PROVIDER lạ ⇒ lỗi', () => {
    expect(() => resolveAiConfig({ GEMINI_API_KEY: 'g', AI_PROVIDER: 'claude' })).toThrow(AiConfigError);
  });
  it('không có khóa nào (hoặc chỉ khoảng trắng) ⇒ lỗi', () => {
    expect(() => resolveAiConfig({})).toThrow(AiConfigError);
    expect(() => resolveAiConfig({ GEMINI_API_KEY: '   ', OPENAI_API_KEY: '' })).toThrow(AiConfigError);
  });
  it('cho phép ghi đè model; từ chối tên model nguy hiểm (đi vào URL)', () => {
    expect(resolveAiConfig({ GEMINI_API_KEY: 'g', GEMINI_MODEL: 'gemini-3.7-flash' }).model).toBe('gemini-3.7-flash');
    expect(resolveAiConfig({ OPENAI_API_KEY: 'o', OPENAI_MODEL: 'gpt-5-mini' }).model).toBe('gpt-5-mini');
    for (const bad of ['../../evil', 'a/b', 'm?key=1', 'a b', 'x'.repeat(80)]) {
      expect(() => resolveAiConfig({ GEMINI_API_KEY: 'g', GEMINI_MODEL: bad }), bad).toThrow(AiConfigError);
    }
  });
});

describe('Gemini', () => {
  it('request đúng định dạng: URL, header khóa, systemInstruction, vai trò model, giới hạn token', async () => {
    const f = vi.fn(async () => geminiOk());
    await generateReply({ config: geminiCfg, system: 'SYS', messages: msgs, fetchImpl: f as any });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent');
    expect(url).not.toContain('gem-SECRET-123'); // khóa KHÔNG nằm trong URL
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('gem-SECRET-123');
    expect(init.method).toBe('POST');
    const body = JSON.parse(init.body as string);
    expect(body.systemInstruction.parts[0].text).toBe('SYS');
    expect(body.contents.map((c: any) => c.role)).toEqual(['user', 'model', 'user']);
    expect(body.contents[2].parts[0].text).toBe('Tập chân thế nào?');
    expect(body.generationConfig.maxOutputTokens).toBeGreaterThanOrEqual(1024);
    expect(JSON.stringify(body)).not.toContain('gem-SECRET-123');
  });

  it('ghép các part và cắt khoảng trắng', async () => {
    const f = async () => jsonRes({ candidates: [{ content: { parts: [{ text: ' Phần 1 ' }, { text: 'Phần 2 ' }] } }] });
    expect(await generateReply({ config: geminiCfg, system: 's', messages: msgs, fetchImpl: f as any })).toBe('Phần 1 Phần 2');
  });

  it('promptFeedback.blockReason ⇒ blocked', async () => {
    const f = async () => jsonRes({ promptFeedback: { blockReason: 'SAFETY' } });
    expect((await kindOf(generateReply({ config: geminiCfg, system: 's', messages: msgs, fetchImpl: f as any }))).kind).toBe('blocked');
  });
  it('finishReason SAFETY không có nội dung ⇒ blocked', async () => {
    const f = async () => jsonRes({ candidates: [{ finishReason: 'SAFETY' }] });
    expect((await kindOf(generateReply({ config: geminiCfg, system: 's', messages: msgs, fetchImpl: f as any }))).kind).toBe('blocked');
  });
  it('không có nội dung (hết token) ⇒ empty', async () => {
    const f = async () => jsonRes({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [] } }] });
    const e = await kindOf(generateReply({ config: geminiCfg, system: 's', messages: msgs, fetchImpl: f as any }));
    expect(e.kind).toBe('empty');
    expect(e.devHint).toContain('MAX_TOKENS');
  });
  it('MAX_TOKENS nhưng có nội dung dở dang vẫn trả về nội dung đó', async () => {
    const f = async () => jsonRes({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: 'Câu trả lời dài…' }] } }] });
    expect(await generateReply({ config: geminiCfg, system: 's', messages: msgs, fetchImpl: f as any })).toBe('Câu trả lời dài…');
  });
});

describe('OpenAI', () => {
  it('request đúng định dạng: Bearer, system đầu tiên, max_completion_tokens, có temperature', async () => {
    const f = vi.fn(async () => openaiOk());
    await generateReply({ config: openaiCfg(), system: 'SYS', messages: msgs, fetchImpl: f as any });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-SECRET-456');
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe('gpt-4.1-mini');
    expect(body.messages[0]).toEqual({ role: 'system', content: 'SYS' });
    expect(body.messages.slice(1).map((m: any) => m.role)).toEqual(['user', 'assistant', 'user']);
    expect(body.max_completion_tokens).toBeGreaterThanOrEqual(1024);
    expect(body.max_tokens).toBeUndefined();
    expect(body.temperature).toBeDefined();
    expect(JSON.stringify(body)).not.toContain('sk-SECRET-456');
  });

  it.each(['gpt-5', 'gpt-5-mini', 'o3', 'o4-mini'])('model suy luận %s KHÔNG gửi temperature', async (model) => {
    const f = vi.fn(async () => openaiOk());
    await generateReply({ config: openaiCfg(model), system: 's', messages: msgs, fetchImpl: f as any });
    expect(JSON.parse((f.mock.calls[0] as any)[1].body).temperature).toBeUndefined();
    expect(isOpenAiReasoningModel(model)).toBe(true);
  });
  it('model thường được nhận diện đúng', () => {
    for (const m of ['gpt-4.1-mini', 'gpt-4o-mini', 'gpt-4.1']) expect(isOpenAiReasoningModel(m)).toBe(false);
  });

  it('parse nội dung', async () => {
    expect(await generateReply({ config: openaiCfg(), system: 's', messages: msgs, fetchImpl: (async () => openaiOk('Đây là câu trả lời')) as any })).toBe('Đây là câu trả lời');
  });
  it('refusal / content_filter ⇒ blocked', async () => {
    const refuse = async () => jsonRes({ choices: [{ message: { content: null, refusal: 'no' } }] });
    const filtered = async () => jsonRes({ choices: [{ finish_reason: 'content_filter', message: { content: '' } }] });
    expect((await kindOf(generateReply({ config: openaiCfg(), system: 's', messages: msgs, fetchImpl: refuse as any }))).kind).toBe('blocked');
    expect((await kindOf(generateReply({ config: openaiCfg(), system: 's', messages: msgs, fetchImpl: filtered as any }))).kind).toBe('blocked');
  });
  it('nội dung rỗng (hết token suy luận) ⇒ empty', async () => {
    const f = async () => jsonRes({ choices: [{ finish_reason: 'length', message: { content: '' } }] });
    expect((await kindOf(generateReply({ config: openaiCfg('gpt-5-mini'), system: 's', messages: msgs, fetchImpl: f as any }))).kind).toBe('empty');
  });
});

describe('OpenRouter Free', () => {
  it('gọi endpoint tương thích OpenAI bằng router miễn phí và parse câu trả lời', async () => {
    const f = vi.fn(async () => openaiOk('Từ model miễn phí'));
    const reply = await generateReply({ config: openrouterCfg, system: 'SYS', messages: msgs, fetchImpl: f as any });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(reply).toBe('Từ model miễn phí');
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer or-SECRET-789');
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe(OPENROUTER_FREE_MODEL);
    expect(body.messages[0]).toEqual({ role: 'system', content: 'SYS' });
    expect(body.max_tokens).toBeGreaterThanOrEqual(1024);
    expect(body.stream).toBe(false);
    expect(body.temperature).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain('or-SECRET-789');
  });
});

describe('Lỗi HTTP và mạng', () => {
  const run = (status: number, body: unknown = { error: { message: 'x' } }, cfg = geminiCfg) =>
    kindOf(generateReply({ config: cfg, system: 's', messages: msgs, fetchImpl: (async () => jsonRes(body, status)) as any }));

  it.each([
    [429, 'rate_limited'], [401, 'auth'], [403, 'auth'], [400, 'bad_request'], [404, 'bad_request'],
    [422, 'bad_request'], [408, 'timeout'], [504, 'timeout'], [500, 'unavailable'], [503, 'unavailable'],
  ])('HTTP %i ⇒ %s', async (status, kind) => {
    expect((await run(status)).kind).toBe(kind);
  });

  it('devHint có thông điệp của nhà cung cấp nhưng đã XÓA khóa API', async () => {
    const e = await run(403, { error: { message: 'API key gem-SECRET-123 is invalid' } });
    expect(e.devHint).toContain('HTTP 403');
    expect(e.devHint).toContain('[REDACTED]');
    expect(e.devHint).not.toContain('gem-SECRET-123');
  });
  it('thân lỗi không phải JSON vẫn phân loại đúng', async () => {
    const f = async () => new Response('<html>Bad Gateway</html>', { status: 502 });
    expect((await kindOf(generateReply({ config: geminiCfg, system: 's', messages: msgs, fetchImpl: f as any }))).kind).toBe('unavailable');
  });
  it('200 nhưng không phải JSON ⇒ unavailable', async () => {
    const f = async () => new Response('không phải json', { status: 200 });
    expect((await kindOf(generateReply({ config: geminiCfg, system: 's', messages: msgs, fetchImpl: f as any }))).kind).toBe('unavailable');
  });
  it('fetch ném lỗi mạng ⇒ network (không lộ khóa)', async () => {
    const f = async () => { throw new TypeError('fetch failed for gem-SECRET-123'); };
    const e = await kindOf(generateReply({ config: geminiCfg, system: 's', messages: msgs, fetchImpl: f as any }));
    expect(e.kind).toBe('network');
    expect(e.devHint).not.toContain('gem-SECRET-123');
  });
  it('AbortError/TimeoutError ⇒ timeout', async () => {
    for (const name of ['AbortError', 'TimeoutError']) {
      const f = async () => { const err = new Error('aborted'); err.name = name; throw err; };
      expect((await kindOf(generateReply({ config: geminiCfg, system: 's', messages: msgs, fetchImpl: f as any }))).kind).toBe('timeout');
    }
  });
  it('truyền signal xuống fetch', async () => {
    const f = vi.fn(async () => geminiOk());
    const signal = AbortSignal.timeout(5000);
    await generateReply({ config: geminiCfg, system: 's', messages: msgs, signal, fetchImpl: f as any });
    expect((f.mock.calls[0] as any)[1].signal).toBe(signal);
  });
});
