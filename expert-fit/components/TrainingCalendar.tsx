'use client';

import { useState } from 'react';
import type { TrainingPlan } from '@/lib/expertCalculator';
import { buildExerciseLibrary, type PlannedExercise } from '@/lib/exerciseLibrary';
import { EXERCISE_MEDIA } from '@/lib/exerciseMedia';
import { buildTrainingWeek, type WeekdayId } from '@/lib/trainingCalendar';
import { ExerciseDetails } from './ExerciseLibrary';

export default function TrainingCalendar({
  training,
  selectedDays,
}: {
  training: TrainingPlan;
  selectedDays: WeekdayId[];
}) {
  const [expandedDays, setExpandedDays] = useState<WeekdayId[]>([]);
  const [selectedExercise, setSelectedExercise] = useState<string | null>(null);
  const week = buildTrainingWeek(training, selectedDays);
  const sessions = buildExerciseLibrary(training);

  return (
    <section className="mb-6 rounded-2xl border border-zinc-800 bg-zinc-900/55 p-4 sm:p-5" aria-labelledby="training-calendar-title">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="training-calendar-title" className="text-lg font-semibold text-zinc-100">Lịch tập tuần này</h2>
          <p className="mt-1 text-xs text-zinc-500">
            {selectedDays.length
              ? 'Đã xếp theo những ngày bạn chọn.'
              : 'Lịch linh hoạt được xếp đều trong tuần, có ngày nghỉ xen kẽ.'}
          </p>
        </div>
        <span className="rounded-full border border-zinc-700 px-3 py-1 text-xs text-zinc-300">{training.splitName}</span>
      </header>

      <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7" aria-label="Các buổi tập trong tuần">
        {week.map(({ id, label, shortLabel, workout, isToday }) => {
          const session = workout ? sessions.find((item) => item.appliesTo.includes(workout.name)) : null;
          const expanded = expandedDays.includes(id);
          const remainingExercises = session?.exercises.slice(3) ?? [];
          const renderExercise = (exercise: PlannedExercise) => {
            const exerciseKey = `${id}-${exercise.id}`;
            const selected = selectedExercise === exerciseKey;
            const detailsId = `${exerciseKey}-details`;

            return (
              <li key={exercise.id} className="rounded-md">
                <button
                  type="button"
                  aria-label={`${exercise.name}, ${exercise.sets} set, ${exercise.reps} lần lặp`}
                  aria-expanded={selected}
                  aria-controls={detailsId}
                  onClick={() => setSelectedExercise(selected ? null : exerciseKey)}
                  className="flex w-full items-center justify-between gap-2 rounded-md py-1 text-left text-[11px] hover:text-yellow-300"
                >
                  <span className="truncate text-zinc-300">{exercise.name}</span>
                  <span className="shrink-0 tabular-nums text-zinc-500">{exercise.sets}×{exercise.reps}</span>
                </button>
                {selected && (
                  <div id={detailsId} className="mt-2 rounded-lg border border-zinc-800 bg-zinc-950/80 p-2">
                    <ExerciseDetails
                      exercise={exercise}
                      url={EXERCISE_MEDIA[exercise.id]}
                      compact
                      mediaExpanded
                    />
                  </div>
                )}
              </li>
            );
          };

          return (
            <li
              key={id}
              aria-current={isToday ? 'date' : undefined}
              className={`min-w-0 rounded-xl border p-3 ${
                isToday ? 'border-yellow-400/70 bg-yellow-400/5' : 'border-zinc-800 bg-zinc-950/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-zinc-400 sm:hidden">{label}</span>
                <span className="hidden text-xs font-medium text-zinc-400 sm:inline">{shortLabel}</span>
                {isToday && <span className="text-[10px] font-semibold uppercase tracking-wide text-yellow-300">Hôm nay</span>}
              </div>
              {workout ? (
                <>
                  <h3 className="mt-2 truncate text-sm font-semibold text-zinc-100">{workout.name}</h3>
                  <p className="mt-1 truncate text-[11px] text-zinc-500">{workout.focus.join(', ')}</p>
                  {session && (
                    <ul className="mt-3 space-y-1.5 border-t border-zinc-800 pt-2">
                      {session.exercises.slice(0, 3).map(renderExercise)}
                    </ul>
                  )}
                  {session && session.exercises.length > 3 && (
                    <>
                      <button
                        type="button"
                        aria-expanded={expanded}
                        aria-controls={`${id}-more-exercises`}
                        onClick={() => {
                          setExpandedDays((current) =>
                            expanded ? current.filter((day) => day !== id) : [...current, id],
                          );
                          if (expanded) {
                            setSelectedExercise((current) => current?.startsWith(`${id}-`) ? null : current);
                          }
                        }}
                        className="mt-2 text-left text-[11px] font-medium text-emerald-300 underline underline-offset-2 hover:text-emerald-200"
                      >
                        {expanded ? 'Thu gọn' : `Xem thêm ${remainingExercises.length} bài tập`}
                      </button>
                      {expanded && (
                        <ul id={`${id}-more-exercises`} className="mt-2 space-y-1.5 border-t border-zinc-800 pt-2">
                          {remainingExercises.map(renderExercise)}
                        </ul>
                      )}
                    </>
                  )}
                </>
              ) : (
                <div className="mt-2">
                  <h3 className="text-sm font-medium text-zinc-200">Nghỉ / phục hồi</h3>
                  <p className="mt-1 text-[11px] leading-5 text-zinc-500">Đi bộ nhẹ hoặc nghỉ tùy cảm nhận.</p>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
