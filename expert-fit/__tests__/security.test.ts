/**
 * Kiểm tra tĩnh mã nguồn: SUPABASE_SERVICE_ROLE_KEY chỉ được chạm tới ở server.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = join(__dirname, '..');
const SOURCE_DIRS = ['app', 'components', 'lib', 'utils'];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}
/** Bỏ comment để chỉ kiểm tra MÃ THẬT (comment được phép nhắc tên biến). */
const stripComments = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

const files = [...SOURCE_DIRS.flatMap((d) => walk(join(ROOT, d))), join(ROOT, 'middleware.ts')].map((abs) => ({
  rel: relative(ROOT, abs).split(sep).join('/'),
  raw: readFileSync(abs, 'utf8'),
  text: stripComments(readFileSync(abs, 'utf8')),
}));

describe('SUPABASE_SERVICE_ROLE_KEY chỉ ở server', () => {
  it('chỉ lib/supabaseAdmin.ts được đọc biến môi trường này', () => {
    const users = files.filter((f) => f.text.includes('SUPABASE_SERVICE_ROLE_KEY')).map((f) => f.rel);
    expect(users).toEqual(['lib/supabaseAdmin.ts']);
  });

  it('không có biến nào có tiền tố NEXT_PUBLIC_ mà chứa SERVICE_ROLE', () => {
    for (const f of files) expect(f.text, f.rel).not.toMatch(/NEXT_PUBLIC_\w*SERVICE/i);
  });

  it('supabaseAdmin.ts bắt đầu bằng `import "server-only"` (build lỗi nếu lọt vào client)', () => {
    const admin = files.find((f) => f.rel === 'lib/supabaseAdmin.ts')!;
    expect(admin.raw).toMatch(/import 'server-only';/);
    expect(admin.raw.indexOf("import 'server-only'")).toBeLessThan(admin.raw.indexOf('@supabase/supabase-js'));
  });

  it('chỉ route handler dưới app/api/ được import supabaseAdmin', () => {
    const importers = files.filter((f) => /supabaseAdmin['"]/.test(f.text) && f.rel !== 'lib/supabaseAdmin.ts').map((f) => f.rel);
    expect(importers.length).toBeGreaterThan(0);
    for (const rel of importers) expect(rel.startsWith('app/api/'), rel).toBe(true);
  });

  it('không file "use client" nào import supabaseAdmin hay server-only', () => {
    for (const f of files.filter((x) => /^\s*(\/\*[\s\S]*?\*\/\s*)?['"]use client['"]/.test(x.raw))) {
      expect(f.text, f.rel).not.toMatch(/supabaseAdmin|server-only/);
    }
  });

  it('client browser (supabaseClient.ts) chỉ dùng ANON key', () => {
    const c = files.find((f) => f.rel === 'lib/supabaseClient.ts')!;
    expect(c.text).toContain('NEXT_PUBLIC_SUPABASE_ANON_KEY');
    expect(c.text).not.toContain('SERVICE_ROLE');
  });
});

describe('Khóa API của nhà cung cấp AI chỉ ở server', () => {
  it('chỉ lib/ai/provider.ts được đọc API key của nhà cung cấp AI', () => {
    const users = files.filter((f) => /GEMINI_API_KEY|OPENAI_API_KEY|OPENROUTER_API_KEY/.test(f.text)).map((f) => f.rel);
    expect(users).toEqual(['lib/ai/provider.ts']);
  });

  it('không biến AI nào có tiền tố NEXT_PUBLIC_', () => {
    for (const f of files) expect(f.text, f.rel).not.toMatch(/NEXT_PUBLIC_\w*(GEMINI|OPENAI|OPENROUTER|AI_)/i);
  });

  it('provider.ts có `import "server-only"`', () => {
    const p = files.find((f) => f.rel === 'lib/ai/provider.ts')!;
    expect(p.raw).toMatch(/import 'server-only';/);
  });

  it('chỉ route dưới app/api/ được import lib/ai/provider', () => {
    const importers = files.filter((f) => /lib\/ai\/provider['"]/.test(f.text)).map((f) => f.rel);
    expect(importers.length).toBeGreaterThan(0);
    for (const rel of importers) expect(rel.startsWith('app/api/'), rel).toBe(true);
  });

  it('không file "use client" nào (kể cả CoachChatbot) nhắc tới khóa AI hoặc import provider/apiHelpers', () => {
    for (const f of files.filter((x) => /^\s*(\/\*[\s\S]*?\*\/\s*)?['"]use client['"]/.test(x.raw))) {
      expect(f.text, f.rel).not.toMatch(/GEMINI|OPENAI|OPENROUTER|lib\/ai\/|apiHelpers|chatLimits/);
    }
  });

  it('CoachChatbot là Client Component và gọi AI qua /api/chat (không gọi thẳng nhà cung cấp)', () => {
    const c = files.find((f) => f.rel === 'components/CoachChatbot.tsx')!;
    expect(c.raw).toMatch(/^'use client';/);
    expect(c.text).toContain("'/api/chat'");
    expect(c.text).not.toMatch(/googleapis|api\.openai/);
  });
});
