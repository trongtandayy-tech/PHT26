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
  it('reveals the remaining exercises for a day and can collapse them again', () => {
    const firstSession = buildExerciseLibrary(training)[0];
    const hiddenExercise = firstSession.exercises[3];
    render(<TrainingCalendar training={training} selectedDays={['mon', 'tue', 'thu', 'sat']} />);

    expect(screen.queryByText(hiddenExercise.name)).toBeNull();
    const expand = screen.getAllByRole('button', { name: /Xem thêm .* bài tập/ })[0];
    fireEvent.click(expand);
    expect(screen.getByText(hiddenExercise.name)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', {
      name: `${hiddenExercise.name}, ${hiddenExercise.sets} set, ${hiddenExercise.reps} lần lặp`,
    }));
    expect(screen.getByText(hiddenExercise.cues[0])).toBeTruthy();
    expect(screen.getByText('Khung video trống')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', {
      name: `${hiddenExercise.name}, ${hiddenExercise.sets} set, ${hiddenExercise.reps} lần lặp`,
    }));
    expect(screen.queryByText(hiddenExercise.cues[0])).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn' }));
    expect(screen.queryByText(hiddenExercise.name)).toBeNull();
  });
});
