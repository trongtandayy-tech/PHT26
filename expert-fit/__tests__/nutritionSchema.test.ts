import { describe, expect, it } from 'vitest';
import { isCalendarDate, mealLogSchema } from '../lib/nutritionSchema';

describe('nutrition request validation', () => {
  it('accepts real calendar dates including leap day and rejects impossible dates', () => {
    expect(isCalendarDate('2024-02-29')).toBe(true);
    expect(isCalendarDate('2025-02-29')).toBe(false);
    expect(isCalendarDate('2025-13-01')).toBe(false);
    expect(isCalendarDate('not-a-date')).toBe(false);
  });

  it('validates portion, meal, date and explicit first-use consent', () => {
    const meal = { foodId: 'rice-white-cooked', portionG: 150, mealType: 'lunch', loggedOn: '2025-03-01' };
    expect(mealLogSchema.safeParse(meal).success).toBe(true);
    expect(mealLogSchema.safeParse({ ...meal, consent: true }).success).toBe(true);
    expect(mealLogSchema.safeParse({ ...meal, portionG: 0 }).success).toBe(false);
    expect(mealLogSchema.safeParse({ ...meal, portionG: 1.5 }).success).toBe(false);
    expect(mealLogSchema.safeParse({ ...meal, mealType: 'brunch' }).success).toBe(false);
    expect(mealLogSchema.safeParse({ ...meal, loggedOn: '2025-02-29' }).success).toBe(false);
    expect(mealLogSchema.safeParse({ ...meal, consent: false }).success).toBe(false);
    expect(mealLogSchema.safeParse({ ...meal, unexpected: 'extra' }).success).toBe(false);
  });
});
