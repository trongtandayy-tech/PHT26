import type { MuscleName, TrainingPlan } from '@/lib/expertCalculator';
import { buildExerciseLibrary, type PlannedExercise } from '@/lib/exerciseLibrary';
import { EXERCISE_MEDIA, resolveMedia } from '@/lib/exerciseMedia';

/** Màu tag theo nhóm cơ — dùng chuỗi tĩnh để Tailwind nhận diện được class. */
const MUSCLE_TAG: Record<MuscleName, string> = {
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
    <details open={defaultOpen} className="group mt-3 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4]">
      <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-xs font-medium text-slate-700 hover:text-[#2A7B6F]">
        <span>{media ? '▶ Xem video tham khảo' : 'Video tham khảo (chưa gắn)'}</span>
        <span aria-hidden className="text-slate-400 transition group-open:rotate-90">›</span>
      </summary>
      <div className="p-3 pt-0">
        <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-white ring-1 ring-[#E6E1D6]">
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
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 border border-dashed border-[#D8D1C3] bg-white p-3 text-center">
              <span className="text-xs font-medium text-slate-500">Khung video trống</span>
              <code className="rounded bg-[#EAF5F2] px-1.5 py-0.5 text-[11px] font-medium text-[#1F5C53]">
                EXERCISE_MEDIA[&apos;{exercise.id}&apos;]
              </code>
              <span className="text-[11px] text-slate-400">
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
        <h4 className="text-sm font-bold text-slate-800">{exercise.name}</h4>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${MUSCLE_TAG[exercise.muscle]}`}>
          {exercise.muscle}
        </span>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg border border-[#ECE7DD] bg-[#FAF8F4] px-2 py-1.5">
          <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Set</dt>
          <dd className="text-base font-bold tabular-nums text-[#2A7B6F]">{exercise.sets}</dd>
        </div>
        <div className="rounded-lg border border-[#ECE7DD] bg-[#FAF8F4] px-2 py-1.5">
          <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Reps</dt>
          <dd className="text-base font-bold tabular-nums text-slate-800">{exercise.reps}</dd>
        </div>
        <div className="rounded-lg border border-[#ECE7DD] bg-[#FAF8F4] px-2 py-1.5">
          <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Nghỉ</dt>
          <dd className="text-xs font-semibold text-slate-800">{exercise.rest}</dd>
        </div>
      </dl>

      <ul className="mt-3 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-600">
        {exercise.cues.map((c, i) => <li key={`${i}-${c}`}>{c}</li>)}
      </ul>

      <ExerciseMedia exercise={exercise} url={url} defaultOpen={mediaExpanded} />
    </div>
  );
}

function ExerciseCard({ exercise, url }: { exercise: PlannedExercise; url?: string }) {
  return (
    <li className="rounded-xl border border-[#ECE7DD] bg-[#FAF8F4]/70 p-4">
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
      <div className="mb-5 border-l-4 border-[#2A7B6F] pl-3">
        <h2 id="exercise-library-title" className="text-xl font-bold tracking-tight text-slate-800">
          Thư viện bài tập chi tiết &amp; Video tham khảo
        </h2>
        <p className="text-sm text-slate-600">
          Số set được tính từ volume {training.weeklySetsPerMuscle[0]}–{training.weeklySetsPerMuscle[1]} set/nhóm cơ/tuần của bạn.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {sessions.map((s) => (
          <article
            key={s.type}
            className="rounded-2xl border border-[#E6E1D6] border-t-4 border-t-[#2A7B6F] bg-white p-5 shadow-[0_2px_14px_rgba(30,41,59,0.04)]"
          >
            <header className="mb-4">
              <h3 className="text-lg font-bold text-slate-800">{s.title}</h3>
              <p className="text-xs text-slate-500">
                {s.appliesTo.join(' · ')} — tổng {s.totalSets} set/buổi
              </p>
            </header>
            <ul className="space-y-3">
              {s.exercises.map((e) => <ExerciseCard key={e.id} exercise={e} url={media[e.id]} />)}
            </ul>
          </article>
        ))}
      </div>

      <p className="mt-4 text-xs text-slate-500">
        Nhóm cơ nhỏ (vai, tay, bắp chân) tính ×0.6 vì đã được kích thích gián tiếp từ bài compound; mỗi bài tối đa 6 set.
        Giảm số set nếu thiếu thời gian, nhưng ưu tiên giữ các bài compound. Dừng ngay nếu đau nhói.
      </p>
    </section>
  );
}