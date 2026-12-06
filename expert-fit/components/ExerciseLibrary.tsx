import type { MuscleName, TrainingPlan } from '@/lib/expertCalculator';
import { buildExerciseLibrary, type PlannedExercise } from '@/lib/exerciseLibrary';
import { EXERCISE_MEDIA, resolveMedia } from '@/lib/exerciseMedia';

/** Màu tag theo nhóm cơ — dùng chuỗi tĩnh để Tailwind nhận diện được class. */
const MUSCLE_TAG: Record<MuscleName, string> = {
  'Ngực': 'bg-rose-500/15 text-rose-300 ring-rose-500/30',
  'Lưng': 'bg-sky-500/15 text-sky-300 ring-sky-500/30',
  'Vai trước/giữa': 'bg-orange-500/15 text-orange-300 ring-orange-500/30',
  'Vai sau': 'bg-fuchsia-500/15 text-fuchsia-300 ring-fuchsia-500/30',
  'Tay trước': 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30',
  'Tay sau': 'bg-teal-500/15 text-teal-300 ring-teal-500/30',
  'Đùi trước': 'bg-violet-500/15 text-violet-300 ring-violet-500/30',
  'Đùi sau': 'bg-indigo-500/15 text-indigo-300 ring-indigo-500/30',
  'Mông': 'bg-pink-500/15 text-pink-300 ring-pink-500/30',
  'Bắp chân': 'bg-lime-500/15 text-lime-300 ring-lime-500/30',
};

/** Khung video: URL động (YouTube/Vimeo/mp4). Chưa có URL thì hiện khung giữ chỗ. */
export function ExerciseMedia({
  exercise,
  url,
  defaultOpen = false,
}: {
  exercise: PlannedExercise;
  url?: string;
  defaultOpen?: boolean;
}) {
  const media = resolveMedia(url);

  return (
    <details open={defaultOpen} className="group mt-3 rounded-lg border border-zinc-800 bg-zinc-950/60">
      <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-xs font-medium text-zinc-300 hover:text-yellow-300">
        <span>{media ? '▶ Xem video tham khảo' : 'Video tham khảo (chưa gắn)'}</span>
        <span aria-hidden className="text-zinc-500 transition group-open:rotate-90">›</span>
      </summary>
      <div className="p-3 pt-0">
        <div className="relative aspect-video w-full overflow-hidden rounded-md bg-zinc-900">
          {media?.kind === 'iframe' && (
            <iframe
              src={media.src}
              title={`Video hướng dẫn ${exercise.name}`}
              loading="lazy"
              allow="accelerometer; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              sandbox="allow-scripts allow-same-origin allow-presentation"
              className="absolute inset-0 h-full w-full border-0"
            />
          )}
          {media?.kind === 'video' && (
            <video src={media.src} controls preload="none" playsInline className="absolute inset-0 h-full w-full object-cover">
              Trình duyệt của bạn không hỗ trợ phát video.
            </video>
          )}
          {!media && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 border border-dashed border-zinc-700 p-3 text-center">
              <span className="text-xs text-zinc-400">Khung video trống</span>
              <code className="rounded bg-zinc-800 px-1.5 py-0.5 text-[11px] text-yellow-300">
                EXERCISE_MEDIA[&apos;{exercise.id}&apos;]
              </code>
              <span className="text-[11px] text-zinc-500">
                {url ? 'URL không hợp lệ hoặc host không được phép' : 'Thêm URL trong lib/exerciseMedia.ts'}
              </span>
            </div>
          )}
        </div>
      </div>
    </details>
  );
}

export function ExerciseDetails({
  exercise,
  url,
  compact = false,
  mediaExpanded = false,
}: {
  exercise: PlannedExercise;
  url?: string;
  compact?: boolean;
  mediaExpanded?: boolean;
}) {
  return (
    <div className={compact ? 'space-y-2' : undefined}>
      <div className="flex items-start justify-between gap-3">
        <h4 className="text-sm font-semibold text-zinc-100">{exercise.name}</h4>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${MUSCLE_TAG[exercise.muscle]}`}>
          {exercise.muscle}
        </span>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-zinc-950/70 px-2 py-1.5">
          <dt className="text-[10px] uppercase tracking-wide text-zinc-500">Set</dt>
          <dd className="text-base font-semibold tabular-nums text-yellow-400">{exercise.sets}</dd>
        </div>
        <div className="rounded-lg bg-zinc-950/70 px-2 py-1.5">
          <dt className="text-[10px] uppercase tracking-wide text-zinc-500">Reps</dt>
          <dd className="text-base font-semibold tabular-nums text-zinc-100">{exercise.reps}</dd>
        </div>
        <div className="rounded-lg bg-zinc-950/70 px-2 py-1.5">
          <dt className="text-[10px] uppercase tracking-wide text-zinc-500">Nghỉ</dt>
          <dd className="text-xs font-medium text-zinc-100">{exercise.rest}</dd>
        </div>
      </dl>

      <ul className="mt-3 list-disc space-y-1 pl-4 text-xs leading-relaxed text-zinc-400">
        {exercise.cues.map((c, i) => <li key={`${i}-${c}`}>{c}</li>)}
      </ul>

      <ExerciseMedia exercise={exercise} url={url} defaultOpen={mediaExpanded} />
    </div>
  );
}

function ExerciseCard({ exercise, url }: { exercise: PlannedExercise; url?: string }) {
  return (
    <li className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
      <ExerciseDetails exercise={exercise} url={url} />
    </li>
  );
}

export default function ExerciseLibrary({
  training,
  media = EXERCISE_MEDIA,
}: {
  training: TrainingPlan;
  /** Truyền map {idBàiTập: URL} để ghi đè (ví dụ lấy từ DB); mặc định dùng lib/exerciseMedia.ts. */
  media?: Record<string, string>;
}) {
  const sessions = buildExerciseLibrary(training);
  if (sessions.length === 0) return null;

  return (
    <section aria-labelledby="exercise-library-title" className="mt-10">
      <div className="mb-5 border-l-4 border-yellow-400 pl-3">
        <h2 id="exercise-library-title" className="text-xl font-semibold tracking-tight text-zinc-100">
          Thư viện bài tập chi tiết &amp; Video tham khảo
        </h2>
        <p className="text-sm text-zinc-400">
          Số set được tính từ volume {training.weeklySetsPerMuscle[0]}–{training.weeklySetsPerMuscle[1]} set/nhóm cơ/tuần của bạn.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {sessions.map((s) => (
          <article key={s.type} className="rounded-2xl border border-zinc-800 border-t-4 border-t-yellow-400 bg-zinc-950 p-5">
            <header className="mb-4">
              <h3 className="text-lg font-semibold text-zinc-100">{s.title}</h3>
              <p className="text-xs text-zinc-500">
                {s.appliesTo.join(' · ')} — tổng {s.totalSets} set/buổi
              </p>
            </header>
            <ul className="space-y-3">
              {s.exercises.map((e) => <ExerciseCard key={e.id} exercise={e} url={media[e.id]} />)}
            </ul>
          </article>
        ))}
      </div>

      <p className="mt-4 text-xs text-zinc-600">
        Nhóm cơ nhỏ (vai, tay, bắp chân) tính ×0.6 vì đã được kích thích gián tiếp từ bài compound; mỗi bài tối đa 6 set.
        Giảm số set nếu thiếu thời gian, nhưng ưu tiên giữ các bài compound. Dừng ngay nếu đau nhói.
      </p>
    </section>
  );
}
