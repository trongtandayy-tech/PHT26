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
    <section
      className="mb-6 rounded-2xl border border-[#E6E1D6] bg-white p-4 shadow-[0_2px_14px_rgba(30,41,59,0.04)] sm:p-5"
      aria-labelledby="training-calendar-title"
    >
      <header className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="training-calendar-title" className="text-lg font-bold text-slate-800">Lịch tập tuần này</h2>
          <p className="mt-1 text-xs text-slate-500">
            {selectedDays.length
              ? 'Đã xếp theo những ngày bạn chọn.'
              : 'Lịch linh hoạt được xếp đều trong tuần, có ngày nghỉ xen kẽ.'}
          </p>
        </div>
        <span className="rounded-full border border-[#B7DDD4] bg-[#EAF5F2] px-3 py-1 text-xs font-semibold text-[#1F5C53]">
          {training.splitName}
        </span>
      </header>

      <ol className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7" aria-label="Các buổi tập trong tuần">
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
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-left text-[11px] transition hover:bg-white hover:text-[#2A7B6F]"
                >
                  <span className="truncate font-medium text-slate-700">{exercise.name}</span>
                  <span className="shrink-0 tabular-nums text-slate-500">{exercise.sets}×{exercise.reps}</span>
                </button>
                {selected && (
                  <div id={detailsId} className="mt-2 rounded-xl border border-[#E6E1D6] bg-white p-2.5 shadow-xs">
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
              className={`min-w-0 rounded-xl border p-3 transition ${
                isToday
                  ? 'border-[#2A7B6F] bg-[#EAF5F2]/65 ring-1 ring-[#2A7B6F]/30'
                  : 'border-[#ECE7DD] bg-[#FAF8F4]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500 sm:hidden">{label}</span>
                <span className="hidden text-xs font-semibold text-slate-500 sm:inline">{shortLabel}</span>
                {isToday && (
                  <span className="rounded-full bg-[#2A7B6F] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                    Hôm nay
                  </span>
                )}
              </div>
              {workout ? (
                <>
                  <h3 className="mt-2 truncate text-sm font-bold text-slate-800">{workout.name}</h3>
                  <p className="mt-1 truncate text-[11px] text-slate-500">{workout.focus.join(', ')}</p>
                  {session && (
                    <ul className="mt-3 space-y-1.5 border-t border-[#E6E1D6] pt-2">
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
                            setSelectedExercise((current) => (current?.startsWith(`${id}-`) ? null : current));
                          }
                        }}
                        className="mt-2 text-left text-[11px] font-semibold text-[#2A7B6F] underline underline-offset-2 hover:text-[#23675D]"
                      >
                        {expanded ? 'Thu gọn' : `Xem thêm ${remainingExercises.length} bài tập`}
                      </button>
                      {expanded && (
                        <ul id={`${id}-more-exercises`} className="mt-2 space-y-1.5 border-t border-[#E6E1D6] pt-2">
                          {remainingExercises.map(renderExercise)}
                        </ul>
                      )}
                    </>
                  )}
                </>
              ) : (
                <div className="mt-2">
                  <h3 className="text-sm font-semibold text-slate-700">Nghỉ / phục hồi</h3>
                  <p className="mt-1 text-[11px] leading-5 text-slate-500">Đi bộ nhẹ hoặc nghỉ tùy cảm nhận.</p>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}