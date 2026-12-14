// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import TrainingCalendar from '../components/TrainingCalendar';
import { generateExpertPlan } from '../lib/expertCalculator';
import { buildExerciseLibrary } from '../lib/exerciseLibrary';

const training = generateExpertPlan({
  age: 30,
  sex: 'male',
  weightKg: 80,
  heightCm: 180,
  goal: 'maintain',
  sessionsPerWeek: 4,
  activityLevel: 'light',
  experience: 'beginner',
}).training;

describe('TrainingCalendar', () => {
  it('mở rộng danh sách bài tập trong ngày, xem chi tiết kỹ thuật & đóng lại được', () => {
    const firstSession = buildExerciseLibrary(training)[0];
    const hiddenExercise = firstSession.exercises[3];
    render(<TrainingCalendar training={training} selectedDays={['mon', 'tue', 'thu', 'sat']} />);

    const expand = screen.getAllByRole('button', { name: /Xem thêm .* bài tập/ })[0];
    fireEvent.click(expand);
    expect(screen.getAllByText(hiddenExercise.name).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', {
      name: `${hiddenExercise.name}, ${hiddenExercise.sets} set, ${hiddenExercise.reps} lần lặp`,
    }));
    expect(screen.getByText(hiddenExercise.cues[0])).toBeTruthy();
    expect(screen.getByText('Khung video trống')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Đóng chi tiết/ }));
    expect(screen.queryByText(hiddenExercise.cues[0])).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn' }));
  });
});