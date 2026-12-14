'use client';

import { useMemo, useState } from 'react';
import type { MuscleName, TrainingPlan } from '@/lib/expertCalculator';
import { buildExerciseLibrary, type PlannedExercise } from '@/lib/exerciseLibrary';
import { EXERCISE_MEDIA } from '@/lib/exerciseMedia';
import { buildTrainingWeek, type WeekdayId } from '@/lib/trainingCalendar';
import { ExerciseDetails } from './ExerciseLibrary';

const MUSCLE_PILL: Record<MuscleName, string> = {
  'Ngực': 'bg-rose-50 text-rose-700 ring-rose-200',
  'Lưng': 'bg-sky-50 text-sky-700 ring-sky-200',
  'Vai trước/giữa': 'bg-orange-50 text-orange-700 ring-orange-200',
  'Vai sau': 'bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-200',
  'Tay trước': 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  'Tay sau': 'bg-teal-50 text-teal-700 ring-teal-200',
  'Đùi trước': 'bg-violet-50 text-violet-700 ring-violet-200',
  'Đùi sau': 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  'Mông': 'bg-pink-50 text-pink-700 ring-pink-200',
  'Bắp chân': 'bg-lime-50 text-lime-800 ring-lime-200',
};

export default function TrainingCalendar({
  training,
  selectedDays,
}: {
  training: TrainingPlan;
  selectedDays: WeekdayId[];
}) {
  const week = buildTrainingWeek(training, selectedDays);
  const sessions = buildExerciseLibrary(training);

  const initialFocusDay = useMemo<WeekdayId>(() => {
    const todayWorkout = week.find((d) => d.isToday && d.workout);
    if (todayWorkout) return todayWorkout.id;
    const firstWorkout = week.find((d) => d.workout);
    return firstWorkout ? firstWorkout.id : week[0].id;
  }, [week]);

  const [focusedDay, setFocusedDay] = useState<WeekdayId>(initialFocusDay);
  const [expandedDays, setExpandedDays] = useState<WeekdayId[]>([]);
  const [selectedExercise, setSelectedExercise] = useState<string | null>(null);

  const activeDaySlot = week.find((d) => d.id === focusedDay) ?? week[0];
  const activeSession = activeDaySlot?.workout
    ? sessions.find((item) => item.appliesTo.includes(activeDaySlot.workout!.name))
    : null;

  const pinnedExercise = useMemo(() => {
    if (!selectedExercise) return null;
    for (const daySlot of week) {
      if (!daySlot.workout) continue;
      const session = sessions.find((item) => item.appliesTo.includes(daySlot.workout!.name));
      const found = session?.exercises.find((ex) => `${daySlot.id}-${ex.id}` === selectedExercise);
      if (found) {
        return { daySlot, exercise: found, detailsId: `${selectedExercise}-details` };
      }
    }
    return null;
  }, [selectedExercise, sessions, week]);

  return (
    <section
      className="mb-6 rounded-2xl border border-[#E6E1D6] bg-white p-4 shadow-[0_2px_14px_rgba(30,41,59,0.04)] sm:p-6"
      aria-labelledby="training-calendar-title"
    >
      {/* Tiêu đề khu vực lịch tuần */}
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="training-calendar-title" className="text-lg font-bold text-slate-800">
            Lịch tập tuần này
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {selectedDays.length
              ? 'Đã xếp theo những ngày bạn chọn · Bấm vào ngày hoặc bài tập để xem chi tiết bên dưới.'
              : 'Lịch linh hoạt xen kẽ ngày nghỉ · Bấm vào ngày hoặc bài tập để xem chi tiết bên dưới.'}
          </p>
        </div>
        <span className="rounded-full border border-[#B7DDD4] bg-[#EAF5F2] px-3 py-1 text-xs font-semibold text-[#1F5C53]">
          {training.splitName}
        </span>
      </header>

      {/* TẦNG 1: Lưới 7 ngày gọn gàng, chiều cao đồng đều */}
      <ol className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7" aria-label="Các buổi tập trong tuần">
        {week.map(({ id, label, shortLabel, workout, isToday }) => {
          const session = workout ? sessions.find((item) => item.appliesTo.includes(workout.name)) : null;
          const expanded = expandedDays.includes(id);
          const isFocused = focusedDay === id;
          const remainingExercises = session?.exercises.slice(3) ?? [];

          const renderExerciseRow = (exercise: PlannedExercise) => {
            const exerciseKey = `${id}-${exercise.id}`;
            const selected = selectedExercise === exerciseKey;
            const detailsId = `${exerciseKey}-details`;

            return (
              <li key={exercise.id}>
                <button
                  type="button"
                  aria-label={`${exercise.name}, ${exercise.sets} set, ${exercise.reps} lần lặp`}
                  aria-expanded={selected}
                  aria-controls={detailsId}
                  onClick={(e) => {
                    e.stopPropagation();
                    setFocusedDay(id);
                    setSelectedExercise(selected ? null : exerciseKey);
                  }}
                  className={`flex w-full items-center justify-between gap-1.5 rounded-lg px-2 py-1 text-left text-[11px] transition ${
                    selected
                      ? 'bg-[#2A7B6F] font-semibold text-white shadow-2xs'
                      : 'text-slate-700 hover:bg-white hover:text-[#2A7B6F]'
                  }`}
                >
                  <span className="truncate font-medium">{exercise.name}</span>
                  <span
                    className={`shrink-0 tabular-nums ${
                      selected ? 'text-white/90' : 'text-slate-400'
                    }`}
                  >
                    {exercise.sets}×{exercise.reps}
                  </span>
                </button>
              </li>
            );
          };

          return (
            <li
              key={id}
              aria-current={isToday ? 'date' : undefined}
              onClick={() => setFocusedDay(id)}
              className={`flex min-w-0 cursor-pointer flex-col justify-between rounded-xl border p-3 transition ${
                isFocused
                  ? 'border-[#2A7B6F] bg-[#EAF5F2]/55 ring-2 ring-[#2A7B6F]/25'
                  : isToday
                    ? 'border-[#96CEC1] bg-[#FAF8F4]'
                    : 'border-[#ECE7DD] bg-[#FAF8F4] hover:border-[#C7DFD9] hover:bg-white'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-bold text-slate-600 sm:hidden">{label}</span>
                  <span className="hidden text-xs font-bold text-slate-600 sm:inline">{shortLabel}</span>
                  {isToday ? (
                    <span className="rounded-full bg-[#2A7B6F] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                      Hôm nay
                    </span>
                  ) : workout && session ? (
                    <span className="text-[10px] font-semibold tabular-nums text-slate-400">
                      {session.exercises.length} bài
                    </span>
                  ) : null}
                </div>

                {workout ? (
                  <>
                    <h3 className="mt-2 truncate text-sm font-bold text-slate-800">{workout.name}</h3>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">{workout.focus.join(', ')}</p>

                    {session && (
                      <ul className="mt-2.5 space-y-1 border-t border-[#E6E1D6] pt-2">
                        {session.exercises.slice(0, 3).map(renderExerciseRow)}
                      </ul>
                    )}

                    {session && session.exercises.length > 3 && (
                      <>
                        <button
                          type="button"
                          aria-expanded={expanded}
                          aria-controls={`${id}-more-exercises`}
                          onClick={(e) => {
                            e.stopPropagation();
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
                          <ul id={`${id}-more-exercises`} className="mt-1.5 space-y-1 border-t border-[#E6E1D6] pt-1.5">
                            {remainingExercises.map(renderExerciseRow)}
                          </ul>
                        )}
                      </>
                    )}
                  </>
                ) : (
                  <div className="mt-2">
                    <h3 className="text-sm font-semibold text-slate-600">Nghỉ / phục hồi</h3>
                    <p className="mt-1 text-[11px] leading-5 text-slate-500">Đi bộ nhẹ hoặc nghỉ tùy cảm nhận.</p>
                  </div>
                )}
              </div>

              <div className="mt-3 border-t border-[#ECE7DD]/80 pt-2 text-right">
                <span className={`text-[10px] font-semibold ${isFocused ? 'text-[#2A7B6F]' : 'text-slate-400'}`}>
                  {isFocused ? '● Đang xem bên dưới' : 'Bấm để xem →'}
                </span>
              </div>
            </li>
          );
        })}
      </ol>

      {/* TẦNG 2: Bảng chi tiết toàn chiều rộng cho ngày & bài tập đang chọn */}
      {activeDaySlot && (
        <div className="mt-5 rounded-2xl border border-[#DCEAE5] bg-[#FAF8F4] p-4 sm:p-5">
          {/* Thanh điều hướng nhanh giữa các ngày */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E1D6] pb-3.5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-[#2A7B6F] px-2.5 py-1 text-xs font-bold text-white">
                  {activeDaySlot.label}
                </span>
                <h3 className="text-base font-bold text-slate-800">
                  {activeDaySlot.workout
                    ? `Buổi ${activeDaySlot.workout.name}`
                    : 'Ngày nghỉ phục hồi cơ bắp'}
                </h3>
                {activeSession && (
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-[#E6E1D6]">
                    {activeSession.exercises.length} bài · {activeSession.totalSets} set
                  </span>
                )}
              </div>
              {activeDaySlot.workout && (
                <p className="mt-1 text-xs text-slate-500">
                  Nhóm cơ tác động: {activeDaySlot.workout.focus.join(' · ')}
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-1" role="group" aria-label="Chuyển nhanh ngày trong tuần">
              {week.map((day) => {
                const active = day.id === activeDaySlot.id;
                return (
                  <button
                    key={day.id}
                    type="button"
                    onClick={() => {
                      setFocusedDay(day.id);
                      setSelectedExercise(null);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      active
                        ? 'bg-[#2A7B6F] text-white shadow-2xs'
                        : 'bg-white text-slate-600 ring-1 ring-[#E6E1D6] hover:border-[#2A7B6F] hover:text-[#2A7B6F]'
                    }`}
                  >
                    {day.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Khung chi tiết bài tập đang chọn — hiển thị ngang 2 cột rộng rãi, không bị bóp chữ */}
          {pinnedExercise && (
            <div
              id={pinnedExercise.detailsId}
              className="mt-4 rounded-2xl border border-[#2A7B6F]/35 bg-white p-4 shadow-xs sm:p-5"
            >
              <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#ECE7DD] pb-2.5">
                <span className="text-xs font-bold uppercase tracking-wider text-[#2A7B6F]">
                  Chi tiết kỹ thuật &amp; Video ({pinnedExercise.daySlot.shortLabel})
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedExercise(null)}
                  className="rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  Đóng chi tiết ✕
                </button>
              </div>
              <ExerciseDetails
                exercise={pinnedExercise.exercise}
                url={EXERCISE_MEDIA[pinnedExercise.exercise.id]}
                compact
                mediaExpanded
                wide
              />
            </div>
          )}

          {/* Danh sách toàn bộ bài tập của ngày đang chọn dạng lưới 2 cột cân đối */}
          {activeSession ? (
            <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {activeSession.exercises.map((ex, idx) => {
                const key = `${activeDaySlot.id}-${ex.id}`;
                const isSelected = selectedExercise === key;
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => setSelectedExercise(isSelected ? null : key)}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                      isSelected
                        ? 'border-[#2A7B6F] bg-[#EAF5F2]/75 ring-1 ring-[#2A7B6F]/30'
                        : 'border-[#E6E1D6] bg-white hover:border-[#96CEC1] hover:shadow-2xs'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EAF5F2] text-xs font-bold text-[#2A7B6F]">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-800">{ex.name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {ex.sets} set × {ex.reps} reps · Nghỉ {ex.rest}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${MUSCLE_PILL[ex.muscle]}`}
                      >
                        {ex.muscle}
                      </span>
                      <span className="text-xs font-semibold text-[#2A7B6F]">
                        {isSelected ? 'Đang mở' : 'Chi tiết ›'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-[#E6E1D6] bg-white p-4 text-sm text-slate-600">
              <p className="font-semibold text-slate-800">Hôm nay là ngày hồi phục cơ bắp</p>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Cơ bắp phát triển trong lúc nghỉ ngơi sau khi chịu kích thích tập luyện. Bạn có thể đi bộ nhẹ 20–30 phút, giãn cơ hoặc nghỉ ngơi hoàn toàn để sẵn sàng cho buổi tiếp theo.
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}