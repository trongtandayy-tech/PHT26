/**
 * planSchema.ts — validate payload từ form Onboarding bằng Zod.
 * Form gửi giá trị dạng chuỗi ("72,5"); ở đây ép kiểu string → number một cách TƯỜNG MINH
 * (regex thập phân nghiêm ngặt, không dùng Number()/coerce vốn nhận cả "0x1F", "1e2", "").
 */
import { z } from 'zod';
import { LIMITS } from './expertCalculator';

const DECIMAL = /^[+-]?\d+([.,]\d+)?$/;

function numeric(label: string, range: readonly [number, number], opts: { int?: boolean } = {}) {
  const [min, max] = range;
  return z
    .union([z.number(), z.string().trim().regex(DECIMAL, `${label} phải là một số`)], {
      error: `${label} là bắt buộc và phải là một số`,
    })
    .transform((v) => (typeof v === 'number' ? v : Number(v.replace(',', '.'))))
    .refine((n) => Number.isFinite(n), `${label} phải là số hợp lệ`)
    .refine((n) => n >= min && n <= max, `${label} phải nằm trong khoảng ${min} – ${max}`)
    .refine((n) => !opts.int || Number.isInteger(n), `${label} phải là số nguyên`);
}

const SEXES = ['male', 'female'] as const;
const GOALS = ['bulk', 'cut', 'maintain'] as const;
const ACTIVITIES = ['sedentary', 'light', 'moderate', 'high', 'athlete'] as const;
const EXPERIENCES = ['beginner', 'intermediate', 'advanced'] as const;
const TRAINING_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

export const profileSchema = z.strictObject({
  age: numeric('Tuổi', LIMITS.age, { int: true }),
  sex: z.enum(SEXES, { error: 'Giới tính không hợp lệ' }),
  weightKg: numeric('Cân nặng', LIMITS.weightKg),
  heightCm: numeric('Chiều cao', LIMITS.heightCm),
  goal: z.enum(GOALS, { error: 'Hãy chọn mục tiêu' }),
  sessionsPerWeek: numeric('Số buổi tập/tuần', LIMITS.sessionsPerWeek, { int: true }),
  activityLevel: z.enum(ACTIVITIES, { error: 'Mức hoạt động không hợp lệ' }),
  experience: z.enum(EXPERIENCES, { error: 'Kinh nghiệm không hợp lệ' }),
  trainingDays: z.array(z.enum(TRAINING_DAYS)).max(6).default([]),
}).refine(
  (profile) =>
    profile.trainingDays.length === 0 ||
    (profile.trainingDays.length === Math.min(profile.sessionsPerWeek, 6) &&
      new Set(profile.trainingDays).size === profile.trainingDays.length),
  { path: ['trainingDays'], message: 'Chọn đúng số ngày tập và không chọn trùng ngày' },
);

export const planRequestSchema = z.strictObject({
  profile: profileSchema,
  consent: z.literal(true, { error: 'Bạn cần đồng ý cho phép lưu dữ liệu' }),
  screening: z.literal(true, { error: 'Bạn cần xác nhận sàng lọc sức khỏe' }),
});

export type ValidatedProfile = z.output<typeof profileSchema>;
export type PlanRequest = z.output<typeof planRequestSchema>;

export interface FieldIssue {
  field: string;
  message: string;
}

export type ParseResult = { ok: true; data: PlanRequest } | { ok: false; issues: FieldIssue[] };

export function parsePlanRequest(body: unknown): ParseResult {
  const r = planRequestSchema.safeParse(body);
  if (r.success) return { ok: true, data: r.data };
  const issues = r.error.issues.map((i) => ({
    field: i.path.join('.') || '(root)',
    message: i.code === 'unrecognized_keys' ? `Trường không được phép: ${i.keys.join(', ')}` : i.message,
  }));
  return { ok: false, issues };
}
