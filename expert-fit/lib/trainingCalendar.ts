import type { TrainingPlan } from './expertCalculator';

export const WEEKDAYS = [
  { id: 'mon', label: 'Thứ Hai', shortLabel: 'T2' },
  { id: 'tue', label: 'Thứ Ba', shortLabel: 'T3' },
  { id: 'wed', label: 'Thứ Tư', shortLabel: 'T4' },
  { id: 'thu', label: 'Thứ Năm', shortLabel: 'T5' },
  { id: 'fri', label: 'Thứ Sáu', shortLabel: 'T6' },
  { id: 'sat', label: 'Thứ Bảy', shortLabel: 'T7' },
  { id: 'sun', label: 'Chủ Nhật', shortLabel: 'CN' },
] as const;

export type WeekdayId = (typeof WEEKDAYS)[number]['id'];
export type ScheduledWorkout = TrainingPlan['days'][number] | null;
export interface ScheduledDay {
  id: WeekdayId;
  label: string;
  shortLabel: string;
  workout: ScheduledWorkout;
  isToday: boolean;
}

const FLEXIBLE_DAYS: Record<number, WeekdayId[]> = {
  1: ['wed'],
  2: ['mon', 'thu'],
  3: ['mon', 'wed', 'fri'],
  4: ['mon', 'tue', 'thu', 'sat'],
  5: ['mon', 'tue', 'thu', 'fri', 'sun'],
  6: ['mon', 'tue', 'wed', 'fri', 'sat', 'sun'],
};

const WEEKDAY_INDEX = new Map(WEEKDAYS.map((day, index) => [day.id, index]));
const WEEKDAY_IDS = new Set<string>(WEEKDAYS.map((day) => day.id));

export function parseWeekdayIds(value: unknown): WeekdayId[] {
  if (
    !Array.isArray(value) ||
    !value.every((day): day is WeekdayId => typeof day === 'string' && WEEKDAY_IDS.has(day)) ||
    new Set(value).size !== value.length
  ) {
    throw new Error('Danh sách ngày tập đã lưu không hợp lệ.');
  }
  return value;
}

export function weekdayFromDate(date: Date): WeekdayId {
  const index = date.getDay();
  return index === 0 ? 'sun' : (WEEKDAYS[index - 1].id);
}

export function buildTrainingWeek(
  training: TrainingPlan,
  selectedDays: WeekdayId[],
  today = new Date(),
): ScheduledDay[] {
  const workoutDays = selectedDays.length ? [...selectedDays] : FLEXIBLE_DAYS[training.days.length];
  if (!workoutDays || workoutDays.length !== training.days.length || new Set(workoutDays).size !== workoutDays.length) {
    throw new Error('Ngày tập đã chọn không khớp với số buổi trong phác đồ.');
  }

  const orderedWorkoutDays = workoutDays.sort((a, b) => {
    const aIndex = WEEKDAY_INDEX.get(a);
    const bIndex = WEEKDAY_INDEX.get(b);
    if (aIndex === undefined || bIndex === undefined) throw new Error('Ngày tập không hợp lệ.');
    return aIndex - bIndex;
  });
  const workoutByWeekday = new Map<WeekdayId, TrainingPlan['days'][number]>();
  orderedWorkoutDays.forEach((weekday, index) => {
    workoutByWeekday.set(weekday, training.days[index]);
  });
  const todayId = weekdayFromDate(today);

  return WEEKDAYS.map((day) => ({
    ...day,
    workout: workoutByWeekday.get(day.id) ?? null,
    isToday: day.id === todayId,
  }));
}
