/**
 * planGuard.ts — kiểm tra dữ liệu `plan` đọc từ Supabase trước khi hiển thị/xuất tệp.
 * RLS chỉ đảm bảo "ai được đọc", không đảm bảo hình dạng JSON; hàm này lấp khoảng trống đó.
 * Trả về null nếu dữ liệu sai version, thiếu trường, hoặc chứa số không hữu hạn.
 */
import { PLAN_VERSION, type ExpertPlan } from './expertCalculator';

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every(isStr);
const isNumPair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every(isNum);

const hasNums = (o: unknown, keys: string[]) => isRec(o) && keys.every((k) => isNum(o[k]));
const hasStrs = (o: unknown, keys: string[]) => isRec(o) && keys.every((k) => isStr(o[k]));

export function parseExpertPlan(value: unknown): ExpertPlan | null {
  if (!isRec(value) || value.version !== PLAN_VERSION || !isStr(value.generatedAt)) return null;
  const { inputs, confidence, warnings, energy, protein, training } = value;

  if (!hasNums(inputs, ['age', 'weightKg', 'heightCm', 'sessionsPerWeek'])) return null;
  if (!hasStrs(inputs, ['sex', 'goal', 'activityLevel', 'experience'])) return null;
  if (!isRec(confidence) || !isNum(confidence.score) || !isStrArr(confidence.missing)) return null;
  if (!isStrArr(warnings) || !isStr(value.effectiveGoal)) return null;

  if (!hasNums(energy, ['bmr', 'tdee', 'activityFactor', 'exerciseKcal', 'requestedAdjustmentPct', 'adjustmentPct', 'targetKcal'])) return null;
  if (!isRec(energy) || typeof energy.floorApplied !== 'boolean') return null;
  if (!isNumPair(energy.weeklyChangePctRange) || !isNumPair(energy.weeklyChangeKgRange)) return null;
  if (!hasNums(energy.macros, ['proteinG', 'fatG', 'carbsG', 'kcalCheck'])) return null;
  if (!isStrArr(energy.autoregulation)) return null;

  if (!hasNums(protein, ['basisWeightKg', 'dailyPerKg', 'dailyG', 'perMealPerKg', 'mealsPerDay', 'perMealG', 'leucineThresholdG', 'minProteinForLeucineG'])) return null;
  if (!isRec(protein) || !isStr(protein.ageGroup) || !isStrArr(protein.notes)) return null;

  if (!hasStrs(training, ['splitName', 'rir', 'restSeconds'])) return null;
  if (!isRec(training)) return null;
  if (!hasNums(training, ['frequencyPerMuscle', 'setsPerMusclePerSession'])) return null;
  if (!isRec(training.frequencyByMuscle) || !Object.values(training.frequencyByMuscle).every(isNum)) return null;
  if (!isNumPair(training.weeklySetsPerMuscle)) return null;
  if (!hasStrs(training.repRanges, ['compound', 'isolation'])) return null;
  if (!isStrArr(training.notes)) return null;
  if (
    !Array.isArray(training.days) ||
    !training.days.every((d) => isRec(d) && isStr(d.name) && isStrArr(d.focus) && isStrArr(d.muscles))
  ) {
    return null;
  }

  return value as unknown as ExpertPlan;
}
