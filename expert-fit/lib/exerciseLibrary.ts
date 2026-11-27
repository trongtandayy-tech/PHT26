/**
 * exerciseLibrary.ts — thư viện bài tập theo buổi (Upper / Lower / Push / Pull / Legs / Toàn thân).
 *
 * Dữ liệu bài tập (ExerciseDef) là cố định; SỐ SET được tính động từ phác đồ của người dùng:
 *   set/nhóm cơ/buổi = volume tuần (trung bình khoảng mục tiêu theo cấp độ) ÷ tần suất tuần của nhóm cơ đó.
 * Nhóm cơ nhỏ (vai, tay, bắp chân) nhân 0.6 vì đã được kích thích gián tiếp từ các bài compound.
 * Mỗi bài tối đa 6 set (lợi ích giảm dần khi dồn quá nhiều set vào một bài).
 * Rep/nghỉ theo nguyên lý Schoenfeld: compound 6–12 reps, nghỉ 2–3 phút; isolation 10–20 reps, nghỉ 1–1,5 phút.
 */
import { MUSCLE, type MuscleName, type TrainingPlan } from './expertCalculator';

export type SessionType = 'upper' | 'lower' | 'push' | 'pull' | 'legs' | 'fullbody';
export type ExerciseRole = 'compound' | 'isolation';

export interface ExerciseDef {
  id: string;
  name: string;
  muscle: MuscleName;
  role: ExerciseRole;
  /** Ghi chú kỹ thuật (hiển thị dạng gạch đầu dòng). */
  cues: string[];
}

export interface PlannedExercise extends ExerciseDef {
  sets: number;
  reps: string;
  rest: string;
}

export interface PlannedSession {
  type: SessionType;
  title: string;
  /** Các buổi trong lịch dùng chung danh sách này (vd "Upper A", "Upper B"). */
  appliesTo: string[];
  totalSets: number;
  exercises: PlannedExercise[];
}

const def = (id: string, name: string, muscle: MuscleName, role: ExerciseRole, cues: string[]): ExerciseDef => ({
  id, name, muscle, role, cues,
});

export const EXERCISES: ExerciseDef[] = [
  // Ngực
  def('bench-press', 'Bench press (tạ đòn)', MUSCLE.chest, 'compound', [
    'Ép bả vai về sau và xuống, giữ chân đạp chắc xuống sàn.',
    'Hạ thanh tới ngực giữa/dưới, khuỷu tay khoảng 45–75° so với thân.',
    'Đẩy lên theo đường hơi chéo về phía vai, không nảy thanh khỏi ngực.',
  ]),
  def('incline-db-press', 'Incline dumbbell press', MUSCLE.chest, 'compound', [
    'Ghế dốc 30–45° để tập trung ngực trên.',
    'Hạ tạ đến mức ngực giãn tối đa nhưng vai vẫn thoải mái.',
    'Không để tạ chạm nhau ở đỉnh; giữ căng ở ngực.',
  ]),
  def('cable-fly', 'Cable fly', MUSCLE.chest, 'isolation', [
    'Khuỷu hơi gập và cố định, chuyển động như ôm một thân cây lớn.',
    'Giãn ngực hết cỡ ở cuối pha hạ, kiểm soát tốc độ.',
  ]),
  // Lưng
  def('lat-pulldown', 'Lat pulldown', MUSCLE.back, 'compound', [
    'Kéo thanh xuống ngực trên, đưa khuỷu xuống và về sau.',
    'Ngả người rất nhẹ, không dùng đà; giữ ngực mở.',
    'Duỗi tay hết cỡ ở trên để giãn xô.',
  ]),
  def('seated-cable-row', 'Seated cable row', MUSCLE.back, 'compound', [
    'Giữ thân cố định, kéo khuỷu về sau sát người.',
    'Ép hai bả vai lại ở cuối động tác, rồi thả chậm.',
  ]),
  def('one-arm-db-row', 'One-arm dumbbell row', MUSCLE.back, 'compound', [
    'Một tay chống ghế, lưng trung lập và song song với sàn.',
    'Kéo khuỷu về phía hông, không xoay thân để lấy đà.',
  ]),
  // Vai trước/giữa
  def('overhead-press', 'Overhead press', MUSCLE.delts, 'compound', [
    'Siết mông và bụng, thanh đi gần mặt rồi đẩy thẳng lên trên đầu.',
    'Không ưỡn lưng quá mức; xương sườn giữ thấp.',
  ]),
  def('lateral-raise', 'Dumbbell lateral raise', MUSCLE.delts, 'isolation', [
    'Khuỷu hơi gập, nâng tạ ra hai bên đến ngang vai.',
    'Không dùng đà từ thân; hạ chậm trong 2–3 giây.',
  ]),
  // Vai sau
  def('face-pull', 'Face pull', MUSCLE.rear, 'isolation', [
    'Kéo dây về phía mặt, khuỷu cao ngang vai, xoay ngoài khớp vai.',
    'Giữ 1 giây ở cuối động tác; dùng tải nhẹ, kỹ thuật chuẩn.',
  ]),
  // Tay trước
  def('incline-db-curl', 'Incline dumbbell curl', MUSCLE.biceps, 'isolation', [
    'Ghế dốc 45–60°, tay buông thẳng sau thân để giãn đầu dài bắp tay.',
    'Khuỷu cố định, không đưa vai ra trước khi cuốn tạ.',
  ]),
  def('hammer-curl', 'Hammer curl', MUSCLE.biceps, 'isolation', [
    'Lòng bàn tay hướng vào nhau suốt động tác.',
    'Khuỷu sát thân, kiểm soát pha hạ.',
  ]),
  // Tay sau
  def('cable-pushdown', 'Cable triceps pushdown', MUSCLE.triceps, 'isolation', [
    'Khuỷu sát thân và cố định, chỉ chuyển động ở khớp khuỷu.',
    'Duỗi tay hoàn toàn ở dưới, trở lại chậm.',
  ]),
  def('overhead-triceps-extension', 'Overhead triceps extension', MUSCLE.triceps, 'isolation', [
    'Đưa tạ/dây ra sau đầu để kéo giãn đầu dài cơ tam đầu.',
    'Giữ khuỷu hướng lên trên, không để chúng bung ra hai bên.',
  ]),
  // Đùi trước
  def('back-squat', 'Back squat', MUSCLE.quads, 'compound', [
    'Đầu gối đi theo hướng mũi chân; hạ tới độ sâu bạn kiểm soát được.',
    'Siết bụng, giữ lưng trung lập; chọn tải cho phép kỹ thuật ổn định.',
  ]),
  def('leg-press', 'Leg press', MUSCLE.quads, 'compound', [
    'Đặt chân ngang vai, hạ tới khi đầu gối gập khoảng 90° mà lưng dưới không rời ghế.',
    'Không khóa cứng đầu gối ở đỉnh.',
  ]),
  def('leg-extension', 'Leg extension', MUSCLE.quads, 'isolation', [
    'Căn trục máy ngang khớp gối; duỗi hết tầm và siết đùi 1 giây.',
    'Hạ chậm, không để tạ rơi xuống.',
  ]),
  // Đùi sau
  def('romanian-deadlift', 'Romanian deadlift', MUSCLE.hams, 'compound', [
    'Đẩy hông ra sau, đầu gối gập nhẹ, lưng trung lập suốt động tác.',
    'Hạ tạ sát chân đến khi đùi sau căng rõ; không cúi bằng lưng.',
  ]),
  def('lying-leg-curl', 'Lying leg curl', MUSCLE.hams, 'isolation', [
    'Giữ hông ép xuống ghế, cuốn gót về phía mông.',
    'Hạ chậm 2–3 giây để tận dụng pha kéo giãn.',
  ]),
  // Mông
  def('hip-thrust', 'Hip thrust', MUSCLE.glutes, 'compound', [
    'Cằm gập nhẹ, xương sườn hạ thấp; siết mông ở đỉnh động tác.',
    'Không ưỡn thắt lưng; cẳng chân gần vuông góc với sàn ở đỉnh.',
  ]),
  // Bắp chân
  def('standing-calf-raise', 'Standing calf raise', MUSCLE.calves, 'isolation', [
    'Dừng 1–2 giây ở vị trí giãn hết cỡ phía dưới, rồi nhón cao nhất có thể.',
    'Chuyển động đều, không nảy.',
  ]),
  def('seated-calf-raise', 'Seated calf raise', MUSCLE.calves, 'isolation', [
    'Tư thế ngồi (gối gập) nhấn mạnh cơ dép; giữ nhịp chậm, đủ tầm.',
  ]),
];

const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]));

/** Danh sách bài (theo thứ tự thực hiện) cho từng loại buổi. */
export const SESSION_EXERCISES: Record<SessionType, string[]> = {
  upper: ['bench-press', 'incline-db-press', 'lat-pulldown', 'seated-cable-row', 'lateral-raise', 'face-pull', 'incline-db-curl', 'cable-pushdown'],
  lower: ['back-squat', 'romanian-deadlift', 'hip-thrust', 'leg-extension', 'lying-leg-curl', 'standing-calf-raise'],
  push: ['bench-press', 'incline-db-press', 'overhead-press', 'lateral-raise', 'cable-pushdown', 'overhead-triceps-extension'],
  pull: ['lat-pulldown', 'seated-cable-row', 'face-pull', 'incline-db-curl', 'hammer-curl'],
  legs: ['leg-press', 'romanian-deadlift', 'hip-thrust', 'leg-extension', 'lying-leg-curl', 'seated-calf-raise'],
  fullbody: ['bench-press', 'seated-cable-row', 'back-squat', 'romanian-deadlift', 'lateral-raise', 'incline-db-curl', 'cable-pushdown', 'standing-calf-raise'],
};

const SESSION_TITLES: Record<SessionType, string> = {
  upper: 'Upper — thân trên',
  lower: 'Lower — thân dưới',
  push: 'Push — đẩy',
  pull: 'Pull — kéo',
  legs: 'Legs — chân',
  fullbody: 'Toàn thân',
};

const MAJOR_MUSCLES: MuscleName[] = [MUSCLE.chest, MUSCLE.back, MUSCLE.quads, MUSCLE.hams, MUSCLE.glutes];
const SMALL_MUSCLE_FACTOR = 0.6;
const MAX_SETS_PER_EXERCISE = 6;

const REST: Record<ExerciseRole, string> = {
  compound: '120–180 giây',
  isolation: '60–90 giây',
};

/** Tên buổi trong lịch (vd "Upper A", "Push B", "Toàn thân C") → loại buổi. */
export function sessionTypeOf(dayName: string): SessionType | null {
  const n = dayName.trim().toLowerCase();
  if (n.startsWith('upper')) return 'upper';
  if (n.startsWith('lower')) return 'lower';
  if (n.startsWith('push')) return 'push';
  if (n.startsWith('pull')) return 'pull';
  if (n.startsWith('legs')) return 'legs';
  if (n.startsWith('toàn thân')) return 'fullbody';
  return null;
}

/** Chia `total` set cho `k` bài (bài đầu — thường là compound — nhận phần dư), mỗi bài ∈ [1, 6]. */
export function allocateSets(total: number, k: number): number[] {
  if (k <= 0) return [];
  const safeTotal = Math.min(Math.max(Math.round(Number.isFinite(total) ? total : 0), k), MAX_SETS_PER_EXERCISE * k);
  const base = Math.floor(safeTotal / k);
  const rem = safeTotal % k;
  return Array.from({ length: k }, (_, i) => base + (i < rem ? 1 : 0));
}

const stripUnit = (s: string) => s.replace(/\s*reps?\s*$/i, '').trim();

/** Tạo danh sách bài tập chi tiết cho các buổi trong phác đồ. */
export function buildExerciseLibrary(training: TrainingPlan): PlannedSession[] {
  const [lo, hi] = training.weeklySetsPerMuscle;
  const weeklyMid = (lo + hi) / 2;
  const compoundReps = stripUnit(training.repRanges.compound);
  const isolationReps = stripUnit(training.repRanges.isolation);

  const order: SessionType[] = [];
  const applies = new Map<SessionType, string[]>();
  for (const d of training.days) {
    const t = sessionTypeOf(d.name);
    if (!t) continue;
    if (!applies.has(t)) {
      applies.set(t, []);
      order.push(t);
    }
    applies.get(t)!.push(d.name);
  }

  return order.map((type) => {
    const defs = SESSION_EXERCISES[type].map((id) => BY_ID.get(id)).filter((e): e is ExerciseDef => !!e);

    // Gom bài theo nhóm cơ (giữ thứ tự)
    const byMuscle = new Map<MuscleName, ExerciseDef[]>();
    for (const e of defs) byMuscle.set(e.muscle, [...(byMuscle.get(e.muscle) ?? []), e]);

    const setsById = new Map<string, number>();
    for (const [muscle, list] of byMuscle) {
      const freq = Math.max(1, training.frequencyByMuscle[muscle] ?? training.frequencyPerMuscle ?? 1);
      const factor = MAJOR_MUSCLES.includes(muscle) ? 1 : SMALL_MUSCLE_FACTOR;
      const target = Math.round((weeklyMid * factor) / freq);
      allocateSets(target, list.length).forEach((s, i) => setsById.set(list[i].id, s));
    }

    const exercises: PlannedExercise[] = defs.map((e) => ({
      ...e,
      sets: setsById.get(e.id) ?? 1,
      reps: e.role === 'compound' ? compoundReps : isolationReps,
      rest: REST[e.role],
    }));

    return {
      type,
      title: SESSION_TITLES[type],
      appliesTo: applies.get(type) ?? [],
      totalSets: exercises.reduce((sum, e) => sum + e.sets, 0),
      exercises,
    };
  });
}
