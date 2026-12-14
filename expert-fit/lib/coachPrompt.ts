/**
 * expertCalculator.ts
 * Engine thuần (pure) — không phụ thuộc React/Supabase, dễ unit test.
 *
 * Đối chiếu nguồn tài liệu thực tế của dự án:
 *  - Schoenfeld (M.A.X. Muscle Periodization): phân kỳ lai (Strength / Metabolic / Hypertrophy),
 *    6–12 reps @ 65–85% 1RM, nghỉ 60–90s, 6–12 sets/nhóm cơ/buổi, nghỉ ≥48h cùng nhóm cơ, step-loading & unloading.
 *  - Phillips (Sports Med 2014): 0.25 g/kg/bữa (cách ~4h) + 0.50 g/kg bữa trước ngủ; 1.3–1.8 g/kg/ngày
 *    khi giảm cân; ưu tiên giảm lipid thay vì carb để giữ hiệu suất tập.
 *  - Helms (The Muscle and Strength Pyramid: Nutrition — Sample v1.0): tháp 5 tầng ưu tiên,
 *    theo dõi 3 bậc (Best / Better / Good), vay mượn 20% calo/ngày, cân trung bình 7 ngày.
 *  - BMI (National Health Survey 2004 - Singapore, Chương 5): tách biệt phân loại cân nặng WHO (Bảng 5.1)
 *    và nhóm nguy cơ sức khỏe bổ sung dành cho người châu Á (Bảng 5.9).
 */

// ───────────────────────── Types ─────────────────────────
export type Sex = 'male' | 'female';
export type Goal = 'bulk' | 'cut' | 'maintain';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'high' | 'athlete';
export type Experience = 'beginner' | 'intermediate' | 'advanced';
export type RawValue = string | number | null | undefined;

export interface RawProfileInput {
  age?: RawValue;
  sex?: RawValue;
  weightKg?: RawValue;
  heightCm?: RawValue;
  goal?: RawValue;
  sessionsPerWeek?: RawValue;
  activityLevel?: RawValue;
  experience?: RawValue;
}

export interface ProfileInput {
  age: number;
  sex: Sex;
  weightKg: number;
  heightCm: number;
  goal: Goal;
  sessionsPerWeek: number;
  activityLevel: ActivityLevel;
  experience: Experience;
}

export interface Confidence {
  score: number; // 0–100
  missing: string[]; // nhãn tiếng Việt của các trường lõi còn thiếu/không hợp lệ
}

export interface EnergyPlan {
  bmr: number;
  tdee: number;
  activityFactor: number; // hệ số hoạt động hằng ngày, KHÔNG gồm buổi tập
  exerciseKcal: number; // calo tập luyện trung bình mỗi ngày (từ số buổi/tuần)
  requestedAdjustmentPct: number; // mức mong muốn theo mục tiêu
  adjustmentPct: number; // mức THỰC TẾ sau khi áp sàn an toàn: +10 = dư 10%, -15 = thâm hụt 15%
  floorApplied: boolean; // true nếu calo bị nâng lên mức sàn an toàn
  targetKcal: number;
  weeklyChangePctRange: [number, number]; // % cân nặng / tuần (âm = giảm)
  weeklyChangeKgRange: [number, number];
  macros: { proteinG: number; fatG: number; carbsG: number; kcalCheck: number };
  autoregulation: string[];
}

export interface ProteinPlan {
  ageGroup: 'adult' | 'older';
  dailyPerKg: number;
  dailyG: number;
  basisWeightKg: number; // cân nặng dùng để tính g/kg (được điều chỉnh khi BMI > 30)
  perMealPerKg: number; // ngưỡng tối thiểu để kích hoạt MPS tối đa (0.25 g/kg theo Phillips 2014)
  mealsPerDay: number;
  perMealG: number;
  leucineThresholdG: number; // giữ field tương thích schema (không gán số bịa từ Phillips 2014)
  minProteinForLeucineG: number;
  meetsLeucineWithMixedProtein: boolean;
  notes: string[];
}

export interface TrainingDay {
  name: string;
  focus: string[]; // nhãn hiển thị
  muscles: string[]; // nhóm cơ chuẩn hóa — dùng để TÍNH tần suất, không khai báo tay
}

export interface TrainingPlan {
  splitName: string;
  days: TrainingDay[];
  frequencyPerMuscle: number; // tần suất THẤP NHẤT trong các nhóm cơ (suy ra từ lịch tập)
  frequencyByMuscle: Record<string, number>;
  weeklySetsPerMuscle: [number, number];
  setsPerMusclePerSession: number;
  repRanges: { compound: string; isolation: string };
  rir: string; // giữ field tương thích schema; lưu cường độ tải %1RM theo Schoenfeld
  restSeconds: string;
  notes: string[];
}

export const PLAN_VERSION = 3 as const;

export interface ExpertPlan {
  version: typeof PLAN_VERSION;
  generatedAt: string;
  inputs: ProfileInput;
  confidence: Confidence;
  /** Mục tiêu thực sự được áp dụng (có thể khác `inputs.goal` vì quy tắc an toàn). */
  effectiveGoal: Goal;
  /** Cảnh báo an toàn sinh ra từ dữ liệu của người dùng (ví dụ BMI thấp). */
  warnings: string[];
  energy: EnergyPlan;
  protein: ProteinPlan;
  training: TrainingPlan;
}

// ───────────────────────── Sanitization ─────────────────────────

const NUMERIC = /^[+-]?\d+([.,]\d+)?$/;

/** Chỉ nhận số thập phân thường ("72", "72.5", "72,5"); từ chối hex, số mũ, đơn vị, Infinity. */
function parseNumeric(value: RawValue): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const t = value.trim();
  if (!NUMERIC.test(t)) return null;
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** Chuyển giá trị bất kỳ → số an toàn. Hỗ trợ dấu phẩy thập phân kiểu Việt ("72,5"). */
export function toNumber(
  value: RawValue,
  fallback: number,
  min = -Infinity,
  max = Infinity,
): number {
  const safeFallback = Number.isFinite(fallback) ? fallback : 0;
  const n = parseNumeric(value);
  return Math.min(max, Math.max(min, n === null ? safeFallback : n));
}

/** Parse nghiêm ngặt (không fallback): trả null nếu rỗng/không hợp lệ/ngoài khoảng. */
function parseStrict(value: RawValue, min: number, max: number): number | null {
  const n = parseNumeric(value);
  return n === null || n < min || n > max ? null : n;
}

function pickEnum<T extends string>(value: RawValue, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

const SEXES = ['male', 'female'] as const;
const GOALS = ['bulk', 'cut', 'maintain'] as const;
const ACTIVITIES = ['sedentary', 'light', 'moderate', 'high', 'athlete'] as const;
const EXPERIENCES = ['beginner', 'intermediate', 'advanced'] as const;

export const LIMITS = {
  age: [18, 100],
  weightKg: [30, 300],
  heightCm: [120, 250],
  sessionsPerWeek: [1, 7],
} as const;

export function sanitizeProfile(raw: RawProfileInput | null | undefined): ProfileInput {
  const r = raw ?? {};
  return {
    age: Math.round(toNumber(r.age, 25, ...LIMITS.age)),
    sex: pickEnum(r.sex, SEXES, 'male'),
    weightKg: round1(toNumber(r.weightKg, 70, ...LIMITS.weightKg)),
    heightCm: round1(toNumber(r.heightCm, 170, ...LIMITS.heightCm)),
    goal: pickEnum(r.goal, GOALS, 'maintain'),
    sessionsPerWeek: Math.round(toNumber(r.sessionsPerWeek, 3, ...LIMITS.sessionsPerWeek)),
    activityLevel: pickEnum(r.activityLevel, ACTIVITIES, 'moderate'),
    experience: pickEnum(r.experience, EXPERIENCES, 'beginner'),
  };
}

const round0 = (n: number) => (Number.isFinite(n) ? Math.round(n) : 0);
const round1 = (n: number) => (Number.isFinite(n) ? Math.round(n * 10) / 10 : 0);
const round2 = (n: number) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : 0);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Lớp phòng thủ cuối: thay mọi số không hữu hạn trong cây object bằng 0. */
export function scrubNumbers<T>(value: T): T {
  if (typeof value === 'number') return (Number.isFinite(value) ? value : 0) as T;
  if (Array.isArray(value)) return value.map(scrubNumbers) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = scrubNumbers(v);
    return out as T;
  }
  return value;
}

// ───────────────────────── Confidence Gate ─────────────────────────
export const CONFIDENCE_GATE = 96;

const CORE_WEIGHTS = {
  age: { w: 20, label: 'Tuổi' },
  weightKg: { w: 20, label: 'Cân nặng' },
  heightCm: { w: 20, label: 'Chiều cao' },
  goal: { w: 19, label: 'Mục tiêu' },
  sessionsPerWeek: { w: 19, label: 'Số buổi tập/tuần' },
} as const;

export function computeConfidence(raw: RawProfileInput | null | undefined): Confidence {
  const r = raw ?? {};
  const valid: Record<keyof typeof CORE_WEIGHTS, boolean> = {
    age: parseStrict(r.age, ...LIMITS.age) !== null,
    weightKg: parseStrict(r.weightKg, ...LIMITS.weightKg) !== null,
    heightCm: parseStrict(r.heightCm, ...LIMITS.heightCm) !== null,
    goal: typeof r.goal === 'string' && (GOALS as readonly string[]).includes(r.goal),
    sessionsPerWeek: parseStrict(r.sessionsPerWeek, ...LIMITS.sessionsPerWeek) !== null,
  };

  let score = 0;
  const missing: string[] = [];
  (Object.keys(CORE_WEIGHTS) as (keyof typeof CORE_WEIGHTS)[]).forEach((k) => {
    if (valid[k]) score += CORE_WEIGHTS[k].w;
    else missing.push(CORE_WEIGHTS[k].label);
  });

  if (typeof r.sex === 'string' && (SEXES as readonly string[]).includes(r.sex)) score += 1;
  if (typeof r.activityLevel === 'string' && (ACTIVITIES as readonly string[]).includes(r.activityLevel)) score += 0.5;
  if (typeof r.experience === 'string' && (EXPERIENCES as readonly string[]).includes(r.experience)) score += 0.5;

  return { score: clamp(Math.round(score), 0, 100), missing };
}

// ───────────────────────── Năng lượng & Macro (Ước tính BMR/TDEE + Hành vi E. Helms) ─────────────────────────
const DAILY_ACTIVITY_FACTOR: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.3,
  moderate: 1.4,
  high: 1.5,
  athlete: 1.6,
};
const KCAL_PER_TRAINING_SESSION = 250;

export function exerciseKcalPerDay(sessionsPerWeek: number): number {
  return round0((clamp(sessionsPerWeek, 0, 7) * KCAL_PER_TRAINING_SESSION) / 7);
}

/** Mifflin-St Jeor (công thức ước tính tham chiếu của ứng dụng) */
export function calcBMR(p: Pick<ProfileInput, 'weightKg' | 'heightCm' | 'age' | 'sex'>): number {
  const weight = toNumber(p.weightKg, 70, ...LIMITS.weightKg);
  const height = toNumber(p.heightCm, 170, ...LIMITS.heightCm);
  const age = toNumber(p.age, 25, ...LIMITS.age);
  const base = 10 * weight + 6.25 * height - 5 * age;
  return Math.max(1, round0(base + (p.sex === 'male' ? 5 : -161)));
}

export function calcTDEE(bmr: number, activity: ActivityLevel, sessionsPerWeek = 0): number {
  const safeBmr = toNumber(bmr, 0, 0, 20000);
  const factor = DAILY_ACTIVITY_FACTOR[activity] ?? DAILY_ACTIVITY_FACTOR.light;
  return round0(safeBmr * factor + exerciseKcalPerDay(sessionsPerWeek));
}

export function referenceWeightKg(weightKg: number, heightCm: number): number {
  const weight = toNumber(weightKg, 70, ...LIMITS.weightKg);
  const hm = toNumber(heightCm, 170, ...LIMITS.heightCm) / 100;
  const w30 = 30 * hm * hm;
  return round1(weight <= w30 ? weight : w30 + 0.25 * (weight - w30));
}

function surplusPct(goal: Goal, exp: Experience, age: number): number {
  if (goal === 'maintain') return 0;
  if (goal === 'cut') return age >= OLDER_AGE_THRESHOLD ? -10 : -15;
  return exp === 'beginner' ? 15 : exp === 'intermediate' ? 10 : 5;
}

function weeklyRatePct(goal: Goal, exp: Experience): [number, number] {
  if (goal === 'maintain') return [0, 0];
  if (goal === 'cut') return [-1.0, -0.5];
  return exp === 'beginner' ? [0.5, 1.0] : exp === 'intermediate' ? [0.25, 0.5] : [0.1, 0.25];
}

export function calcEnergy(input: ProfileInput, protein: ProteinPlan): EnergyPlan {
  const p = sanitizeProfile(input);
  const bmr = calcBMR(p);
  const factor = DAILY_ACTIVITY_FACTOR[p.activityLevel];
  const exerciseKcal = exerciseKcalPerDay(p.sessionsPerWeek);
  const tdee = calcTDEE(bmr, p.activityLevel, p.sessionsPerWeek);
  const requested = surplusPct(p.goal, p.experience, p.age);

  const floorKcal = Math.max(bmr, p.sex === 'male' ? 1500 : 1200);
  const rawKcal = round0(tdee * (1 + requested / 100));
  const targetKcal = Math.max(rawKcal, floorKcal);
  const floorApplied = targetKcal > rawKcal;
  const adjustmentPct = tdee > 0 ? round0((targetKcal / tdee - 1) * 100) : 0;

  const basis = toNumber(protein.basisWeightKg, p.weightKg, ...LIMITS.weightKg);
  const proteinG = protein.dailyG;
  const fatFloorPerKg = p.goal === 'cut' ? 0.65 : 0.8;
  const fatPctShare = p.goal === 'cut' ? 0.2 : 0.25;
  let fatG = round0(Math.max(fatFloorPerKg * basis, (fatPctShare * targetKcal) / 9));
  let carbsG = round0((targetKcal - proteinG * 4 - fatG * 9) / 4);
  if (carbsG < 0) {
    fatG = round0(Math.max(0.5 * basis, (targetKcal - proteinG * 4) / 9));
    carbsG = Math.max(0, round0((targetKcal - proteinG * 4 - fatG * 9) / 4));
  }
  const kcalCheck = round0(proteinG * 4 + fatG * 9 + carbsG * 4);

  let [lo, hi] = weeklyRatePct(p.goal, p.experience);
  let kgA = round2((p.weightKg * lo) / 100);
  let kgB = round2((p.weightKg * hi) / 100);
  if (floorApplied) {
    const energyKg = ((targetKcal - tdee) * 7) / 7700;
    kgA = round2(energyKg * 0.75);
    kgB = round2(energyKg * 1.25);
    lo = round2((kgA / p.weightKg) * 100);
    hi = round2((kgB / p.weightKg) * 100);
  }

  const macroTolerance = p.goal === 'cut' ? '±10 g' : '±20 g carb/protein và ±10 g béo';
  const autoregulation: string[] = [
    'Theo dõi cân nặng bằng trung bình 7 ngày thay vì dao động từng ngày (Helms).',
    `Hệ thống theo dõi 3 bậc (Helms): Best (đúng macro trong biên độ ${macroTolerance}), Better (đúng protein + tổng calo ±100 kcal), Good (đúng tổng calo ±100 kcal).`,
    'Quy tắc vay mượn (Borrowing — Helms): có thể dịch chuyển tối đa 20% calo/macro giữa các ngày hoặc canh trung bình cả tuần 7 ngày.',
    'Ăn ít nhất 1 khẩu phần trái cây hoặc rau xanh cho mỗi 1.000 kcal nạp vào (Helms).',
  ];
  if (p.goal === 'cut') {
    autoregulation.push(
      'Khi giảm cân, giảm chậm giúp hạn chế mất khối nạc; ưu tiên giảm chất béo trước để giữ carb cho buổi tập nặng (Phillips 2014).',
    );
  } else {
    autoregulation.push(
      'Giai đoạn ngoài mùa giải (off-season): không cần quá khắt khe từng gram carb/fat mỗi ngày, chỉ cần giữ đủ protein và tốc độ tăng cân chậm ổn định (Helms).',
    );
  }

  return {
    bmr,
    tdee,
    activityFactor: factor,
    exerciseKcal,
    requestedAdjustmentPct: requested,
    adjustmentPct,
    floorApplied,
    targetKcal,
    weeklyChangePctRange: [Math.min(lo, hi), Math.max(lo, hi)],
    weeklyChangeKgRange: [Math.min(kgA, kgB), Math.max(kgA, kgB)],
    macros: { proteinG, fatG, carbsG, kcalCheck },
    autoregulation,
  };
}

// ───────────────────────── Phillips (2014): Protein ─────────────────────────
export const OLDER_AGE_THRESHOLD = 65;
const PER_MEAL_PHILLIPS = 0.25;
const PRE_SLEEP_PER_KG = 0.5;

export function calcProtein(input: ProfileInput): ProteinPlan {
  const p = sanitizeProfile(input);
  const older = p.age >= OLDER_AGE_THRESHOLD;
  const perMealPerKg = PER_MEAL_PHILLIPS;

  const dailyPerKg = 1.8;
  const basisWeightKg = referenceWeightKg(p.weightKg, p.heightCm);
  const dailyG = round0(dailyPerKg * basisWeightKg);

  const mealsPerDay = 5;
  const mainMealG = round0(perMealPerKg * basisWeightKg);
  const preSleepG = round0(PRE_SLEEP_PER_KG * basisWeightKg);
  const perMealG = mainMealG;

  const notes: string[] = [
    `Theo Phillips (2014): liều tối ưu kích hoạt tổng hợp protein cơ (MPS) là ~0.25 g/kg mỗi bữa (~${mainMealG} g/bữa), cách nhau khoảng 4 giờ.`,
    `Nên có 1 bữa trước khi ngủ gấp đôi (~0.50 g/kg ≈ ${preSleepG} g) để hạn chế dị hóa cơ ban đêm; tránh ăn lắt nhắt liên tục vì gây trơ MPS.`,
    'Mức 1.3–1.8 g/kg/ngày giúp bảo toàn khối nạc khi thâm hụt calo; Phillips (2014) lưu ý mức >2.5 g/kg/ngày chưa có bằng chứng rõ rệt về lợi ích thêm.',
    'Ở người có chức năng thận bình thường, chế độ ăn giàu protein (lên tới 2.8 g/kg/ngày) không có bằng chứng gây hại thận (Phillips 2014).',
  ];

  return {
    ageGroup: older ? 'older' : 'adult',
    dailyPerKg,
    dailyG,
    basisWeightKg,
    perMealPerKg,
    mealsPerDay,
    perMealG,
    leucineThresholdG: 0,
    minProteinForLeucineG: 0,
    meetsLeucineWithMixedProtein: true,
    notes,
  };
}

// ───────────────────────── Schoenfeld (M.A.X. Muscle Periodization): Huấn luyện ─────────────────────────
export const MUSCLE = {
  chest: 'Ngực',
  back: 'Lưng',
  delts: 'Vai trước/giữa',
  rear: 'Vai sau',
  biceps: 'Tay trước',
  triceps: 'Tay sau',
  quads: 'Đùi trước',
  hams: 'Đùi sau',
  glutes: 'Mông',
  calves: 'Bắp chân',
} as const;
const M = MUSCLE;
export type MuscleName = (typeof MUSCLE)[keyof typeof MUSCLE];
const ALL_MUSCLES: string[] = Object.values(M);
const UPPER: string[] = [M.chest, M.back, M.delts, M.rear, M.biceps, M.triceps];
const LOWER: string[] = [M.quads, M.hams, M.glutes, M.calves];
const PUSH: string[] = [M.chest, M.delts, M.triceps];
const PULL: string[] = [M.back, M.rear, M.biceps];

const day = (name: string, muscles: string[], focus?: string[]): TrainingDay => ({
  name,
  muscles,
  focus: focus ?? muscles,
});
const fullBody = (name: string) => day(name, ALL_MUSCLES, ['Cả cơ thể']);

const SPLITS: Record<number, { name: string; days: TrainingDay[] }> = {
  1: { name: 'Toàn thân', days: [fullBody('Toàn thân')] },
  2: { name: 'Toàn thân x2', days: [fullBody('Toàn thân A'), fullBody('Toàn thân B')] },
  3: { name: 'Toàn thân x3', days: [fullBody('Toàn thân A'), fullBody('Toàn thân B'), fullBody('Toàn thân C')] },
  4: {
    name: 'Upper / Lower',
    days: [day('Upper A', UPPER), day('Lower A', LOWER), day('Upper B', UPPER), day('Lower B', LOWER)],
  },
  5: {
    name: 'Upper / Lower + Push / Pull / Legs',
    days: [day('Upper', UPPER), day('Lower', LOWER), day('Push', PUSH), day('Pull', PULL), day('Legs', LOWER)],
  },
  6: {
    name: 'Push / Pull / Legs x2',
    days: [
      day('Push A', PUSH),
      day('Pull A', PULL),
      day('Legs A', LOWER),
      day('Push B', PUSH),
      day('Pull B', PULL),
      day('Legs B', LOWER),
    ],
  },
};

export function muscleFrequency(days: TrainingDay[]): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(ALL_MUSCLES.map((m) => [m, 0]));
  for (const d of days) for (const m of d.muscles) out[m] = (out[m] ?? 0) + 1;
  return out;
}

const BASE_WEEKLY_SETS: Record<Experience, [number, number]> = {
  beginner: [10, 12],
  intermediate: [12, 18],
  advanced: [16, 24],
};

export function weeklySetRange(experience: Experience, age: number): [number, number] {
  const [a, b] = BASE_WEEKLY_SETS[experience] ?? BASE_WEEKLY_SETS.beginner;
  const scale = toNumber(age, 25, ...LIMITS.age) >= OLDER_AGE_THRESHOLD ? 0.8 : 1;
  const lo = Math.max(6, round0(a * scale));
  const hi = Math.max(lo, round0(b * scale));
  return [lo, hi];
}

export function calcTraining(input: ProfileInput): TrainingPlan {
  const p = sanitizeProfile(input);
  const older = p.age >= OLDER_AGE_THRESHOLD;
  const splitKey = clamp(p.sessionsPerWeek, 1, 6);
  const split = SPLITS[splitKey];

  const weekly = weeklySetRange(p.experience, p.age);
  const mid = (weekly[0] + weekly[1]) / 2;
  const frequencyByMuscle = muscleFrequency(split.days);
  const minFreq = Math.max(1, Math.min(...Object.values(frequencyByMuscle)));
  const setsPerSession = clamp(round0(mid / minFreq), 4, 12);
  const loadIntensity = '65–85% 1RM';

  const notes: string[] = [
    'Chu kỳ Phì đại (Hypertrophy ~10 tuần — Schoenfeld): 6–12 reps ở mức 65–85% 1RM, nghỉ 60–90 giây giữa các hiệp, 6–12 sets/nhóm cơ/buổi.',
    'Tăng tải bậc thang (Step Loading — Schoenfeld): Tuần 1 (10–12 reps), Tuần 2 (8–10 reps), Tuần 3 (6–8 reps), Tuần 4 Unloading (15+ reps ở ~50% 1RM, không tập tới failure).',
    'Chu kỳ bổ trợ trong mô hình lai (Schoenfeld): Strength (~8 tuần: 1–5 reps @ 90+% 1RM, nghỉ 3 phút, 4 sets/bài) và Metabolic (~4 tuần: 15–20 reps @ 50–60% 1RM, nghỉ ≤30 giây).',
    'Giải phẫu ứng dụng (Schoenfeld): tập đa góc độ, đa mặt phẳng chuyển động và thay đổi độ rộng tay/chân; nghỉ tối thiểu 48 giờ cho cùng nhóm cơ.',
    'Cardio chống nhiễu đồng thời (Schoenfeld): Steady-state 30–45 phút (60–70% MHR, RPE 5–6, 4–5 ngày/tuần) hoặc HIIT 15–20 phút (3 ngày/tuần); ưu tiên đạp xe hơn chạy bộ.',
  ];
  if (minFreq < 2) {
    notes.push('Mỗi nhóm cơ hiện chỉ tập 1 lần/tuần — Schoenfeld khuyến nghị lịch 3–4+ buổi/tuần để tối ưu kích thích lặp lại sau mỗi 48 giờ.');
  }
  if (p.sessionsPerWeek > 6) {
    notes.push('Buổi thứ 7 nên là nghỉ chủ động hoặc cardio nhẹ (~50–60% VO2 Max) để cơ thể siêu bù trừ.');
  }
  if (older) {
    notes.push('Từ 65 tuổi: ưu tiên kiểm soát kỹ thuật và tăng tải từ tốn theo khả năng hồi phục.');
  }

  return {
    splitName: split.name,
    days: split.days,
    frequencyPerMuscle: minFreq,
    frequencyByMuscle,
    weeklySetsPerMuscle: weekly,
    setsPerMusclePerSession: setsPerSession,
    repRanges: { compound: '6–12 reps', isolation: '6–12 reps' },
    rir: loadIntensity,
    restSeconds: '60–90 giây (Hypertrophy), 3 phút (Strength), ≤ 30 giây (Metabolic)',
    notes,
  };
}

// ───────────────────────── BMI & Entry point ─────────────────────────
export const UNDERWEIGHT_BMI = 18.5;

export function calcBMI(weightKg: number, heightCm: number): number {
  const w = toNumber(weightKg, 70, ...LIMITS.weightKg);
  const m = toNumber(heightCm, 170, ...LIMITS.heightCm) / 100;
  return round1(w / (m * m));
}

export interface BmiClassification {
  bmi: number;
  /** Bảng 5.1 — Phân loại tình trạng cân nặng quốc tế của WHO */
  whoStatus: 'Thiếu cân' | 'Cân nặng bình thường' | 'Thừa cân (Tiền béo phì)' | 'Thừa cân (Béo phì)';
  whoRange: string;
  /** Bảng 5.9 — Các nhóm nguy cơ sức khỏe bổ sung dành cho người châu Á (WHO Expert Consultation, 2004) */
  asianRisk: 'Ngoài khung 18,5+ (Thiếu cân)' | 'Nguy cơ thấp' | 'Nguy cơ trung bình' | 'Nguy cơ cao';
  asianRange: string;
  tone: 'underweight' | 'normal' | 'moderate' | 'high';
}

/**
 * Phân loại BMI theo đúng 2 hệ thống tách biệt trong tài liệu
 * National Health Survey 2004 (Singapore), Chương 5 — Obesity (Bảng 5.1 & Bảng 5.9).
 */
export function classifyBMI(weightKg: number, heightCm: number): BmiClassification {
  const bmi = calcBMI(weightKg, heightCm);

  let whoStatus: BmiClassification['whoStatus'];
  let whoRange: string;
  if (bmi < 18.5) {
    whoStatus = 'Thiếu cân';
    whoRange = '< 18,5 kg/m²';
  } else if (bmi < 25) {
    whoStatus = 'Cân nặng bình thường';
    whoRange = '18,5 – 24,9 kg/m²';
  } else if (bmi < 30) {
    whoStatus = 'Thừa cân (Tiền béo phì)';
    whoRange = '25,0 – 29,9 kg/m²';
  } else {
    whoStatus = 'Thừa cân (Béo phì)';
    whoRange = '≥ 30,0 kg/m²';
  }

  let asianRisk: BmiClassification['asianRisk'];
  let asianRange: string;
  let tone: BmiClassification['tone'];
  if (bmi < 18.5) {
    asianRisk = 'Ngoài khung 18,5+ (Thiếu cân)';
    asianRange = '< 18,5 kg/m²';
    tone = 'underweight';
  } else if (bmi < 23) {
    asianRisk = 'Nguy cơ thấp';
    asianRange = '18,5 – 22,9 kg/m²';
    tone = 'normal';
  } else if (bmi < 27.5) {
    asianRisk = 'Nguy cơ trung bình';
    asianRange = '23,0 – 27,4 kg/m²';
    tone = 'moderate';
  } else {
    asianRisk = 'Nguy cơ cao';
    asianRange = '≥ 27,5 kg/m²';
    tone = 'high';
  }

  return { bmi, whoStatus, whoRange, asianRisk, asianRange, tone };
}

export function generateExpertPlan(raw: RawProfileInput | null | undefined): ExpertPlan {
  const inputs = sanitizeProfile(raw);
  const confidence = computeConfidence(raw);
  const warnings: string[] = [];

  const effective: ProfileInput = { ...inputs };
  const bmi = calcBMI(inputs.weightKg, inputs.heightCm);
  if (inputs.goal === 'cut' && bmi < UNDERWEIGHT_BMI) {
    effective.goal = 'maintain';
    warnings.push(
      `BMI của bạn (${bmi}) thấp hơn ${UNDERWEIGHT_BMI}: không nên giảm mỡ. Phác đồ được chuyển sang duy trì; hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng trước khi thay đổi cân nặng.`,
    );
  }
  if (inputs.age >= OLDER_AGE_THRESHOLD) {
    warnings.push('Từ 65 tuổi, hãy khám sức khỏe và hỏi bác sĩ trước khi tăng protein hoặc cường độ tập.');
    if (effective.goal === 'cut') {
      warnings.push('Với người từ 65 tuổi, mức thâm hụt calo được giới hạn ở 10% để hạn chế mất cơ.');
    }
  }

  const protein = calcProtein(effective);
  const energy = calcEnergy(effective, protein);
  const training = calcTraining(effective);

  if (energy.floorApplied) {
    warnings.push(
      `Calo mục tiêu được nâng lên mức sàn an toàn (${energy.targetKcal} kcal) nên mức điều chỉnh thực tế là ${energy.adjustmentPct}% thay vì ${energy.requestedAdjustmentPct}%.`,
    );
  }
  if (protein.basisWeightKg < inputs.weightKg) {
    warnings.push(
      `BMI trên 30: protein và chất béo được tính trên cân nặng điều chỉnh (${protein.basisWeightKg} kg) thay vì cân nặng thật.`,
    );
  }

  return scrubNumbers<ExpertPlan>({
    version: PLAN_VERSION,
    generatedAt: new Date().toISOString(),
    inputs,
    confidence,
    effectiveGoal: effective.goal,
    warnings,
    energy,
    protein,
    training,
  });
}