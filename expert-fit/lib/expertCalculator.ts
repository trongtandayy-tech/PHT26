/**
 * expertCalculator.ts
 * Engine thuần (pure) — không phụ thuộc React/Supabase, dễ unit test.
 *
 *  - Helms     : BMR (Mifflin-St Jeor), TDEE, calo mục tiêu, macro, tốc độ thay đổi cân nặng
 *  - Phillips  : protein/ngày + liều protein/bữa theo độ tuổi (0.24 g/kg < 65; 0.40 g/kg >= 65), ngưỡng leucine
 *  - Schoenfeld: volume (set/nhóm cơ/tuần), tần suất, split, RIR, rep range
 *
 * Mọi đầu vào đều đi qua sanitizeProfile() → không bao giờ sinh NaN/Infinity.
 *
 * LƯU Ý VỀ NGUỒN: các hằng số bên dưới là DIỄN GIẢI của dự án dựa trên các nguyên lý
 * trong tài liệu của từng tác giả, KHÔNG phải ý kiến hay sự bảo chứng của họ. Cần một người
 * có chuyên môn (HLV/chuyên gia dinh dưỡng) rà soát trước khi phát hành:
 *   - Helms     : mức dư/thâm hụt calo, tốc độ thay đổi cân nặng, protein 1.8–2.2 g/kg
 *   - Phillips  : 0.24 g/kg/bữa (<65) và 0.40 g/kg/bữa (≥65); ngưỡng leucine 2.5/3.0 g
 *   - Schoenfeld: 10–20 set/nhóm cơ/tuần, tần suất ≥2, dải rep 6–30, RIR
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
  adjustmentPct: number; // mức THỰC TẾ sau khi áp sàn an toàn: +10 = dư 10%, -20 = thâm hụt 20%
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
  perMealPerKg: number; // ngưỡng tối thiểu để kích hoạt MPS tối đa
  mealsPerDay: number;
  perMealG: number;
  leucineThresholdG: number;
  minProteinForLeucineG: number; // lượng protein hỗn hợp (~8% leucine) để đạt ngưỡng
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
  rir: string;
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
  age: [18, 100], // chỉ dành cho người trưởng thành: thanh thiếu niên đang phát triển, không nên thâm hụt calo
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
/**
 * Trọng số: 5 trường lõi = 98 điểm; 3 trường phụ (có smart default) = 2 điểm.
 * Đủ 5 trường lõi hợp lệ ⇒ 98% ≥ ngưỡng mở khóa 96% — người dùng không bị kẹt
 * bởi các trường phụ không bắt buộc.
 */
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

// ───────────────────────── Helms: năng lượng & macro ─────────────────────────
/**
 * Hệ số hoạt động hằng ngày KHÔNG gồm giờ tập (tránh đếm trùng với số buổi tập).
 * Calo tập luyện được cộng riêng theo số buổi/tuần.
 */
const DAILY_ACTIVITY_FACTOR: Record<ActivityLevel, number> = {
  sedentary: 1.2, // ngồi nhiều, làm văn phòng
  light: 1.3, // đứng/đi lại nhẹ
  moderate: 1.4, // đi lại nhiều (giáo viên, bán hàng)
  high: 1.5, // lao động tay chân
  athlete: 1.6, // lao động rất nặng
};
const KCAL_PER_TRAINING_SESSION = 250; // ước lượng trung bình cho một buổi tập kháng lực

export function exerciseKcalPerDay(sessionsPerWeek: number): number {
  return round0((clamp(sessionsPerWeek, 0, 7) * KCAL_PER_TRAINING_SESSION) / 7);
}
/** Mifflin-St Jeor */
export function calcBMR(p: Pick<ProfileInput, 'weightKg' | 'heightCm' | 'age' | 'sex'>): number {
  // Guard clauses: không bao giờ nhận giá trị âm / 0 / NaN dù hàm được gọi trực tiếp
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

/**
 * Cân nặng dùng để tính protein/chất béo theo g/kg.
 * BMI ≤ 30: dùng cân thật. BMI > 30: cân ở BMI 30 cộng 25% phần vượt (liên tục tại BMI 30),
 * để người nặng cân không bị ra mức protein/chất béo phi thực tế.
 */
export function referenceWeightKg(weightKg: number, heightCm: number): number {
  const weight = toNumber(weightKg, 70, ...LIMITS.weightKg);
  const hm = toNumber(heightCm, 170, ...LIMITS.heightCm) / 100; // luôn > 0
  const w30 = 30 * hm * hm;
  return round1(weight <= w30 ? weight : w30 + 0.25 * (weight - w30));
}

function surplusPct(goal: Goal, exp: Experience, age: number): number {
  if (goal === 'maintain') return 0;
  // Người từ 65 tuổi dễ mất cơ khi giảm cân nhanh: giới hạn thâm hụt 10%
  if (goal === 'cut') return age >= OLDER_AGE_THRESHOLD ? -10 : -20;
  return exp === 'beginner' ? 15 : exp === 'intermediate' ? 10 : 5;
}

function weeklyRatePct(goal: Goal, exp: Experience): [number, number] {
  if (goal === 'maintain') return [0, 0];
  if (goal === 'cut') return [-1.0, -0.5];
  return exp === 'beginner' ? [0.5, 1.0] : exp === 'intermediate' ? [0.25, 0.5] : [0.1, 0.25];
}

export function calcEnergy(input: ProfileInput, protein: ProteinPlan): EnergyPlan {
  const p = sanitizeProfile(input); // guard: idempotent, chặn giá trị ngoài khoảng
  const bmr = calcBMR(p);
  const factor = DAILY_ACTIVITY_FACTOR[p.activityLevel];
  const exerciseKcal = exerciseKcalPerDay(p.sessionsPerWeek);
  const tdee = calcTDEE(bmr, p.activityLevel, p.sessionsPerWeek);
  const requested = surplusPct(p.goal, p.experience, p.age);

  // Sàn an toàn: không thấp hơn BMR hay mức tối thiểu theo giới.
  const floorKcal = Math.max(bmr, p.sex === 'male' ? 1500 : 1200);
  const rawKcal = round0(tdee * (1 + requested / 100));
  const targetKcal = Math.max(rawKcal, floorKcal);
  const floorApplied = targetKcal > rawKcal;
  // Mức điều chỉnh THỰC TẾ (không phải mức mong muốn)
  const adjustmentPct = tdee > 0 ? round0((targetKcal / tdee - 1) * 100) : 0;

  // Protein và chất béo tính trên cân nặng tham chiếu
  const basis = toNumber(protein.basisWeightKg, p.weightKg, ...LIMITS.weightKg);
  const proteinG = protein.dailyG;
  let fatG = round0(Math.max(0.8 * basis, (0.2 * targetKcal) / 9));
  let carbsG = round0((targetKcal - proteinG * 4 - fatG * 9) / 4);
  if (carbsG < 0) {
    // Hạ chất béo xuống tối thiểu 0.6 g/kg trước khi chấp nhận carb = 0
    fatG = round0(Math.max(0.6 * basis, (targetKcal - proteinG * 4) / 9));
    carbsG = Math.max(0, round0((targetKcal - proteinG * 4 - fatG * 9) / 4));
  }
  const kcalCheck = round0(proteinG * 4 + fatG * 9 + carbsG * 4);

  // Tốc độ thay đổi cân nặng: theo bảng; nếu sàn bị kích hoạt thì suy ra từ cân bằng năng lượng thực
  let [lo, hi] = weeklyRatePct(p.goal, p.experience);
  let kgA = round2((p.weightKg * lo) / 100);
  let kgB = round2((p.weightKg * hi) / 100);
  if (floorApplied) {
    const energyKg = ((targetKcal - tdee) * 7) / 7700; // 7700 kcal xấp xỉ 1 kg
    kgA = round2(energyKg * 0.75);
    kgB = round2(energyKg * 1.25);
    lo = round2((kgA / p.weightKg) * 100);
    hi = round2((kgB / p.weightKg) * 100);
  }

  const autoregulation: string[] = [
    'Cân mỗi sáng sau khi đi vệ sinh, dùng trung bình 7 ngày thay vì từng ngày.',
    'Sau 2–3 tuần: nếu xu hướng cân lệch khỏi khoảng mục tiêu, điều chỉnh ±100–200 kcal (chủ yếu từ carb).',
  ];
  if (p.goal === 'cut') {
    autoregulation.push(
      'Diet break (ăn ở mức duy trì) 1–2 tuần sau mỗi 8–12 tuần cắt; refeed 1–2 ngày/tuần nếu mệt mỏi, hiệu suất tập giảm.',
    );
  } else if (p.goal === 'bulk') {
    autoregulation.push(
      'Nếu tăng cân nhanh hơn khoảng mục tiêu, giảm 100–200 kcal để hạn chế tăng mỡ; mỗi 12–16 tuần cân nhắc một giai đoạn duy trì.',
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
// ───────────────────────── Phillips: protein ─────────────────────────
export const OLDER_AGE_THRESHOLD = 65;
const PER_MEAL_YOUNG = 0.24; // g/kg/bữa
const PER_MEAL_OLDER = 0.4; // g/kg/bữa
const LEUCINE_FRACTION_MIXED = 0.08; // ~8% leucine trong protein hỗn hợp

export function calcProtein(input: ProfileInput): ProteinPlan {
  const p = sanitizeProfile(input); // guard: idempotent, chặn giá trị ngoài khoảng
  const older = p.age >= OLDER_AGE_THRESHOLD;
  const perMealPerKg = older ? PER_MEAL_OLDER : PER_MEAL_YOUNG;

  const baseDaily = p.goal === 'cut' ? 2.2 : 1.8; // g/kg/ngày (Helms/Phillips)
  // Luôn đủ ≥ 3 bữa chạm ngưỡng MPS
  const dailyPerKg = round2(Math.max(baseDaily, perMealPerKg * 3));
  const mealsPerDay = clamp(Math.floor(dailyPerKg / perMealPerKg), 3, 5);

  const basisWeightKg = referenceWeightKg(p.weightKg, p.heightCm);
  const dailyG = round0(dailyPerKg * basisWeightKg);
  const perMealG = round0(dailyG / mealsPerDay);

  const leucineThresholdG = older ? 3.0 : 2.5;
  const minProteinForLeucineG = round0(leucineThresholdG / LEUCINE_FRACTION_MIXED);
  const meetsLeucine = perMealG >= minProteinForLeucineG;

  const notes: string[] = [
    older
      ? 'Từ 65 tuổi, cơ thể kháng đồng hóa: cần ~0.40 g/kg protein mỗi bữa để kích hoạt MPS tối đa.'
      : 'Dưới 65 tuổi: ~0.24 g/kg protein mỗi bữa đã đủ ngưỡng tối thiểu để kích hoạt MPS.',
    `Chia đều ${mealsPerDay} bữa, mỗi bữa ≈ ${perMealG} g protein.`,
  ];
  if (!meetsLeucine) {
    notes.push(
      `Bữa chỉ ${perMealG} g protein hỗn hợp có thể chưa đủ ${leucineThresholdG} g leucine; ưu tiên nguồn giàu leucine (whey, trứng, thịt nạc, sữa) hoặc tăng lượng protein bữa đó.`,
    );
  }
  if (older) notes.push('Kết hợp tập kháng lực đều đặn để tăng độ nhạy đồng hóa với protein.');

  return {
    ageGroup: older ? 'older' : 'adult',
    dailyPerKg,
    dailyG,
    basisWeightKg,
    perMealPerKg,
    mealsPerDay,
    perMealG,
    leucineThresholdG,
    minProteinForLeucineG,
    meetsLeucineWithMixedProtein: meetsLeucine,
    notes,
  };
}

// ───────────────────────── Schoenfeld: huấn luyện ─────────────────────────
/** Nhóm cơ chuẩn hóa; tách vai trước/giữa và vai sau để tính tần suất đúng. */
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

/** Đếm số buổi/tuần mà mỗi nhóm cơ được tập, trực tiếp từ lịch. */
export function muscleFrequency(days: TrainingDay[]): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(ALL_MUSCLES.map((m) => [m, 0]));
  for (const d of days) for (const m of d.muscles) out[m] = (out[m] ?? 0) + 1;
  return out;
}
/**
 * Volume mục tiêu (set trực tiếp / nhóm cơ / tuần) theo cấp độ — theo nguyên lý của Schoenfeld:
 * khoảng ≥10 set/tuần cho hiệu quả phì đại rõ rệt; người có kinh nghiệm cần nhiều hơn người mới.
 *   Mới tập: 10–12 | Trung cấp và Nâng cao: 12–16
 */
const BASE_WEEKLY_SETS: Record<Experience, [number, number]> = {
  beginner: [10, 12],
  intermediate: [12, 16],
  advanced: [12, 16],
};

/** Scale volume động theo cấp độ và tuổi (≥65 tuổi giảm ~20% để quản lý hồi phục, tối thiểu 8 set). */
export function weeklySetRange(experience: Experience, age: number): [number, number] {
  const [a, b] = BASE_WEEKLY_SETS[experience] ?? BASE_WEEKLY_SETS.beginner;
  const scale = toNumber(age, 25, ...LIMITS.age) >= OLDER_AGE_THRESHOLD ? 0.8 : 1;
  const lo = Math.max(8, round0(a * scale));
  const hi = Math.max(lo, round0(b * scale));
  return [lo, hi];
}

export function calcTraining(input: ProfileInput): TrainingPlan {
  const p = sanitizeProfile(input); // guard: idempotent, chặn giá trị ngoài khoảng
  const older = p.age >= OLDER_AGE_THRESHOLD;
  const splitKey = clamp(p.sessionsPerWeek, 1, 6);
  const split = SPLITS[splitKey];

  const weekly = weeklySetRange(p.experience, p.age);
  const mid = (weekly[0] + weekly[1]) / 2;
  const frequencyByMuscle = muscleFrequency(split.days);
  const minFreq = Math.max(1, Math.min(...Object.values(frequencyByMuscle)));
  const setsPerSession = Math.max(1, round0(mid / minFreq));

  const rir = older ? '2–3' : p.experience === 'beginner' ? '2–3' : p.experience === 'intermediate' ? '1–3' : '0–2';

  const notes: string[] = [
    'Tăng cơ hiệu quả với dải 6–30 reps nếu đủ gần failure; ưu tiên 6–12 reps cho bài compound.',
    'Tăng tải/reps dần (progressive overload); khi hiệu suất giảm 2 buổi liên tiếp, giảm 30–50% volume trong 1 tuần (deload).',
  ];
  if (p.experience !== 'beginner') {
    notes.push(
      'Nếu tiến bộ chững lại từ 4 tuần trở lên dù ăn ngủ đủ, tăng dần 1–2 set/nhóm cơ/tuần (tối đa khoảng 20 set).',
    );
  }
  if (minFreq < 2) {
    notes.push('Mỗi nhóm cơ chỉ tập 1 lần/tuần — nên nâng lên ≥2 buổi/tuần nếu lịch cho phép (tối ưu hơn cho phì đại).');
  }
  if (p.sessionsPerWeek > 6) {
    notes.push('Buổi thứ 7 nên là nghỉ chủ động hoặc cardio nhẹ; cơ thể cần ≥1 ngày hồi phục.');
  }
  if (older) {
    notes.push('Ưu tiên kỹ thuật, nghỉ 2–3 phút giữa các set compound và tăng volume từ từ mỗi 2–3 tuần.');
  }
  if (p.goal === 'cut') {
    notes.push('Khi giảm mỡ: giữ cường độ (tải) và hạ volume nếu hồi phục kém, để bảo toàn khối cơ.');
  }

  return {
    splitName: split.name,
    days: split.days,
    frequencyPerMuscle: minFreq,
    frequencyByMuscle,
    weeklySetsPerMuscle: weekly,
    setsPerMusclePerSession: setsPerSession,
    repRanges: { compound: '6–12 reps', isolation: '10–20 reps' },
    rir,
    restSeconds: '90–180 giây (compound), 60–90 giây (isolation)',
    notes,
  };
}

// ───────────────────────── Entry point ─────────────────────────
/** BMI < 18.5 (thiếu cân) thì không áp dụng giảm mỡ. */
export const UNDERWEIGHT_BMI = 18.5;

export function calcBMI(weightKg: number, heightCm: number): number {
  // Chiều cao được kẹp ≥ 120 cm nên không bao giờ chia cho 0 hay ra số âm
  const w = toNumber(weightKg, 70, ...LIMITS.weightKg);
  const m = toNumber(heightCm, 170, ...LIMITS.heightCm) / 100;
  return round1(w / (m * m));
}

export function generateExpertPlan(raw: RawProfileInput | null | undefined): ExpertPlan {
  const inputs = sanitizeProfile(raw);
  const confidence = computeConfidence(raw);
  const warnings: string[] = [];

  // Quy tắc an toàn: các tính toán dùng `effective`, còn `inputs` giữ nguyên lựa chọn của người dùng.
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
