import { describe, expect, it } from 'vitest';
import { generateExpertPlan } from '../lib/expertCalculator';
import { buildTrainingWeek, weekdayFromDate } from '../lib/trainingCalendar';

const plan = (sessionsPerWeek: number) =>
  generateExpertPlan({
    age: 30,
    sex: 'male',
    weightKg: 80,
    heightCm: 180,
    goal: 'maintain',
    sessionsPerWeek,
    activityLevel: 'light',
    experience: 'beginner',
  }).training;

describe('training calendar', () => {
  it('places selected workouts in weekday order and leaves the other days as rest days', () => {
    const week = buildTrainingWeek(plan(3), ['fri', 'mon', 'wed'], new Date(2026, 11, 7));
    expect(week.map(({ workout }) => workout?.name ?? 'Rest')).toEqual([
      'Toàn thân A',
      'Rest',
      'Toàn thân B',
      'Rest',
      'Toàn thân C',
      'Rest',
      'Rest',
    ]);
    expect(week.find(({ isToday }) => isToday)?.id).toBe('mon');
  });

  it('automatically spaces flexible plans across the week', () => {
    const week = buildTrainingWeek(plan(4), [], new Date(2026, 11, 9));
    expect(week.filter(({ workout }) => workout).map(({ id }) => id)).toEqual(['mon', 'tue', 'thu', 'sat']);
    expect(week.find(({ isToday }) => isToday)?.id).toBe('wed');
  });

  it('rejects selected weekdays that do not match the workout count', () => {
    expect(() => buildTrainingWeek(plan(3), ['mon', 'fri'])).toThrow(/không khớp/);
  });

  it.each([
    [new Date(2026, 11, 7), 'mon'],
    [new Date(2026, 11, 13), 'sun'],
  ] as const)('maps %s to %s', (date, expected) => {
    expect(weekdayFromDate(date)).toBe(expected);
  });
});
