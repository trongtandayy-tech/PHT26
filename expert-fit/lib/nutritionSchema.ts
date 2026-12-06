import { z } from 'zod';

const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isCalendarDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export const mealLogSchema = z.strictObject({
  foodId: z.string().trim().min(1).max(80),
  portionG: z.number().int().min(1).max(2000),
  mealType: z.enum(MEAL_TYPES),
  loggedOn: z.string().refine(isCalendarDate, 'Ngày ghi món không hợp lệ'),
  consent: z.literal(true).optional(),
});

export const mealLogIdSchema = z.uuid();
export type MealType = (typeof MEAL_TYPES)[number];
