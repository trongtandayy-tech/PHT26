import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { generateExpertPlan } from '../lib/expertCalculator';
import { parseExpertPlan } from '../lib/planGuard';
import { buildCSV, exportPlanToPDF, localDateStamp } from '../utils/exportUtils';

const raw = { age: 70, sex: 'female', weightKg: '58,5', heightCm: 160, goal: 'cut', sessionsPerWeek: 4 };

describe('planGuard', () => {
  it('chấp nhận plan hợp lệ, từ chối sai version / thiếu trường / số hỏng', () => {
    const plan = generateExpertPlan(raw);
    expect(parseExpertPlan(JSON.parse(JSON.stringify(plan)))).not.toBeNull();
    expect(parseExpertPlan({ ...plan, version: 1 })).toBeNull();
    expect(parseExpertPlan({ ...plan, energy: undefined })).toBeNull();
    expect(parseExpertPlan({ ...plan, energy: { ...plan.energy, tdee: 'x' } })).toBeNull();
    expect(parseExpertPlan(null)).toBeNull();
    expect(parseExpertPlan('abc')).toBeNull();
  });
});

describe('Ngày theo giờ địa phương', () => {
  it('01:30 sáng ngày 14 giờ địa phương vẫn là ngày 14 (không bị lùi về 13 như khi dùng UTC)', () => {
    expect(localDateStamp(new Date(2026, 10, 14, 1, 30))).toBe('2026-11-14');
    expect(localDateStamp(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('CSV', () => {
  it('có dòng sep=, ngay sau BOM để Excel đúng cột ở mọi cài đặt vùng', () => {
    expect(buildCSV(generateExpertPlan(raw)).startsWith('\uFEFFsep=,\r\n')).toBe(true);
  });

  it('có BOM, giữ nguyên số có dấu, vẫn chặn công thức', () => {
    const plan = generateExpertPlan(raw);
    const csv = buildCSV(plan);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"-0.');
    expect(csv).not.toContain(`"'-0.`);
    expect(buildCSV({ ...plan, warnings: ['=HYPERLINK("http://x")'] })).toContain(`"'=HYPERLINK`);
  });
});

describe('PDF', () => {
  const made: string[] = [];
  afterEach(() => {
    made.splice(0).forEach((f) => rmSync(f, { force: true }));
    vi.unstubAllGlobals();
  });

  async function run(fetchImpl: (u: string) => Promise<unknown>) {
    vi.stubGlobal('fetch', fetchImpl);
    const before = new Set(readdirSync('.'));
    await exportPlanToPDF(generateExpertPlan(raw));
    const created = readdirSync('.').filter((f) => f.endsWith('.pdf') && !before.has(f));
    made.push(...created);
    return created;
  }

  it('xuất được PDF với font Roboto', async () => {
    const created = await run(async (u) => {
      const b = readFileSync(`public${u}`);
      return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
    });
    expect(created).toHaveLength(1);
    expect(statSync(created[0]).size).toBeGreaterThan(10_000);
  });

  it('vẫn xuất được PDF khi tải font thất bại (fallback bỏ dấu)', async () => {
    const created = await run(async () => ({ ok: false }));
    expect(created).toHaveLength(1);
  });
});
