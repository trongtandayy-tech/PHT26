'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { ExpertPlan } from '@/lib/expertCalculator';
import { parseExpertPlan } from '@/lib/planGuard';
import { parseWeekdayIds, type WeekdayId } from '@/lib/trainingCalendar';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';
import TrainingCalendar from '@/components/TrainingCalendar';
import ExerciseLibrary from '@/components/ExerciseLibrary';

export default function TrainingWorkspace() {
  const [plan, setPlan] = useState<ExpertPlan | null>(null);
  const [selectedDays, setSelectedDays] = useState<WeekdayId[]>([]);
  const [loading, setLoading] = useState(true);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [schemaNotice, setSchemaNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseBrowserClient();
        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (authError || !authData.user) throw new Error('Bạn cần đăng nhập để xem lịch tập.');
        const userId = authData.user.id;

        const [planResult, profileResult] = await Promise.all([
          supabase
            .from('expert_plans')
            .select('plan')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from('user_profiles')
            .select('training_days')
            .eq('user_id', userId)
            .maybeSingle(),
        ]);
        if (planResult.error) throw new Error(planResult.error.message);
        if (profileResult.error) {
          if (!cancelled) {
            setSelectedDays([]);
            setSchemaNotice(
              profileResult.error.code === '42703'
                ? 'Lịch đang được chia tự động xen kẽ ngày tập – ngày nghỉ trong tuần.'
                : `Đang dùng lịch gợi ý (${profileResult.error.message}).`,
            );
          }
        } else if (!cancelled) {
          try {
            setSelectedDays(profileResult.data ? parseWeekdayIds(profileResult.data.training_days) : []);
            setSchemaNotice(null);
          } catch (cause) {
            setSelectedDays([]);
            setSchemaNotice(cause instanceof Error ? cause.message : 'Ngày tập đã lưu không hợp lệ; đang dùng lịch gợi ý.');
          }
        }

        if (!cancelled) {
          const parsed = planResult.data ? parseExpertPlan(planResult.data.plan) : null;
          setPlan(parsed);
          setStale(Boolean(planResult.data) && parsed === null);
        }
      } catch (cause) {
        if (!cancelled) setError(eMessage(cause));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-[#F6F4EF] p-8 text-slate-600">
        <p role="status">Đang tải lịch tập…</p>
      </div>
    );
  }

  if (error || !plan) {
    return (
      <div className="min-h-screen w-full bg-[#F6F4EF] text-slate-800">
        <main className="mx-auto min-h-[60vh] w-full max-w-5xl px-4 py-10 sm:px-8">
          <h1 className="text-2xl font-bold text-slate-800">Lịch tập</h1>
          {error ? (
            <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              {error}
            </p>
          ) : (
            <section className="mt-5 rounded-2xl border border-[#E6E1D6] bg-white p-6 shadow-[0_2px_14px_rgba(30,41,59,0.04)]">
              <h2 className="text-lg font-bold text-slate-800">
                {stale ? 'Phác đồ đã lưu không tương thích' : 'Bạn chưa có kế hoạch tập luyện'}
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                {stale
                  ? 'Tạo lại kế hoạch để xem lịch tập và bài tập chi tiết.'
                  : 'Tạo kế hoạch cá nhân để xếp lịch theo trình độ và số buổi tập của bạn.'}
              </p>
              <Link
                href="/onboarding?returnTo=training"
                className="mt-5 inline-flex rounded-xl bg-[#2A7B6F] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#23675D]"
              >
                Tạo kế hoạch tập
              </Link>
            </section>
          )}
        </main>
      </div>
    );
  }

  const experienceLabels = { beginner: 'Mới bắt đầu', intermediate: 'Đã có nền tảng', advanced: 'Nâng cao' } as const;
  const [minSets, maxSets] = plan.training.weeklySetsPerMuscle;
  const freq = Math.max(1, plan.training.frequencyPerMuscle);
  const perSessionLo = Math.max(3, Math.round(minSets / freq));
  const perSessionHi = Math.max(perSessionLo, Math.round(maxSets / freq));

  return (
    <div className="min-h-screen w-full bg-[#F6F4EF] text-slate-800">
      <main className="mx-auto min-h-screen w-full max-w-6xl px-4 py-8 sm:px-8">
        <header className="mb-6 rounded-2xl border border-[#E6E1D6] bg-white p-5 shadow-[0_2px_14px_rgba(30,41,59,0.04)] sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#2A7B6F]">
                Kế hoạch theo trình độ · {experienceLabels[plan.inputs.experience]}
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-800 sm:text-3xl">
                Lịch tập của bạn
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                {plan.training.splitName} · {plan.inputs.sessionsPerWeek} buổi/tuần · Nghỉ tối thiểu 48 giờ trước khi tập lại cùng nhóm cơ
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/dashboard"
                className="rounded-xl border border-[#D8D1C3] bg-[#FAF8F4] px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-white"
              >
                Xem tổng quan dinh dưỡng
              </Link>
              <Link
                href="/onboarding?returnTo=training"
                className="rounded-xl bg-[#2A7B6F] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#23675D]"
              >
                Đổi ngày / Làm lại lịch
              </Link>
            </div>
          </div>

          <dl className="mt-5 grid grid-cols-1 gap-3 border-t border-[#ECE7DD] pt-4 sm:grid-cols-3">
            <div className="rounded-xl bg-[#FAF8F4] px-4 py-3 ring-1 ring-[#ECE7DD]">
              <dt className="text-xs font-semibold text-slate-600">Khối lượng tuần (Volume)</dt>
              <dd className="mt-1 text-base font-bold text-slate-800">
                {minSets}–{maxSets} hiệp / nhóm cơ / tuần
              </dd>
              <dd className="mt-1 text-xs leading-relaxed text-slate-500">
                Tương đương <strong className="text-slate-700">{perSessionLo}–{perSessionHi} hiệp/buổi</strong> cho mỗi nhóm cơ (gồm 1–2 bài tập).
              </dd>
            </div>

            <div className="rounded-xl bg-[#FAF8F4] px-4 py-3 ring-1 ring-[#ECE7DD]">
              <dt className="text-xs font-semibold text-slate-600">Mức tạ &amp; Nhịp lặp (Schoenfeld)</dt>
              <dd className="mt-1 text-base font-bold text-[#2A7B6F]">
                65–85% 1RM · 6–12 lần / hiệp
              </dd>
              <dd className="mt-1 text-xs leading-relaxed text-slate-500">
                Chọn mức tạ nâng được <strong className="text-slate-700">6–12 lần</strong> đúng kỹ thuật; 2 lần cuối thấy cơ mỏi rõ.
              </dd>
            </div>

            <div className="rounded-xl bg-[#FAF8F4] px-4 py-3 ring-1 ring-[#ECE7DD]">
              <dt className="text-xs font-semibold text-slate-600">Thời gian nghỉ giữa các hiệp</dt>
              <dd className="mt-1 text-base font-bold text-slate-800">
                2–3 phút (bài nặng) · 1–1,5 phút (bài phụ)
              </dd>
              <dd className="mt-1 text-xs leading-relaxed text-slate-500">
                Nghỉ <strong className="text-slate-700">120–180s</strong> ở bài đa khớp (Squat, Bench); <strong className="text-slate-700">60–90s</strong> ở bài cô lập.
              </dd>
            </div>
          </dl>

          {schemaNotice && (
            <p role="status" className="mt-3 text-xs text-slate-500">
              {schemaNotice}
            </p>
          )}
        </header>

        {stale && (
          <p role="alert" className="mb-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Phác đồ đã lưu thuộc phiên bản cũ hoặc không đọc được. Hãy bấm &ldquo;Đổi ngày / Làm lại lịch&rdquo; để cập nhật công thức mới nhất.
          </p>
        )}
        {plan.warnings.length > 0 && (
          <div
            role="alert"
            className="mb-5 space-y-1 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            {plan.warnings.map((warning, index) => (
              <p key={`${index}-${warning}`}>{warning}</p>
            ))}
          </div>
        )}

        <TrainingCalendar training={plan.training} selectedDays={selectedDays} />
        <ExerciseLibrary training={plan.training} />
      </main>
    </div>
  );
}

function eMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : 'Không tải được lịch tập.';
}