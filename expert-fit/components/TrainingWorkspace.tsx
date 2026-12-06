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
                ? 'Cơ sở dữ liệu chưa có cột ngày tập đã chọn. Tạm dùng lịch gợi ý; hãy chạy supabase/schema.sql để lưu ngày bạn chọn.'
                : `Không đọc được ngày tập đã lưu; tạm dùng lịch gợi ý. Chi tiết: ${profileResult.error.message}`,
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
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Không tải được lịch tập.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return <p role="status" className="p-8 text-center text-zinc-400">Đang tải lịch tập…</p>;
  }

  if (error || !plan) {
    return (
      <main className="mx-auto min-h-[60vh] w-full max-w-5xl px-4 py-10 text-zinc-100 sm:px-8">
        <h1 className="text-2xl font-semibold">Lịch tập</h1>
        {error ? (
          <p role="alert" className="mt-4 rounded-xl border border-red-900 bg-red-950/60 p-4 text-sm text-red-200">{error}</p>
        ) : (
          <section className="mt-5 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
            <h2 className="text-lg font-medium">{stale ? 'Phác đồ đã lưu không tương thích' : 'Bạn chưa có kế hoạch tập luyện'}</h2>
            <p className="mt-2 text-sm text-zinc-400">
              {stale ? 'Tạo lại kế hoạch để xem lịch tập và bài tập chi tiết.' : 'Tạo kế hoạch cá nhân để xếp lịch theo trình độ và số buổi tập của bạn.'}
            </p>
            <Link href="/onboarding?returnTo=training" className="mt-5 inline-flex rounded-lg bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-zinc-950">
              Tạo kế hoạch tập
            </Link>
          </section>
        )}
      </main>
    );
  }

  const experienceLabels = { beginner: 'Mới bắt đầu', intermediate: 'Đã có nền tảng', advanced: 'Nâng cao' } as const;

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-4 py-8 text-zinc-100 sm:px-8">
      <header className="mb-5">
        <p className="text-sm font-semibold tracking-wide text-emerald-300">KẾ HOẠCH THEO TRÌNH ĐỘ</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Lịch tập của bạn</h1>
        <p className="mt-2 text-sm text-zinc-400">
          {experienceLabels[plan.inputs.experience]} · {plan.training.splitName} · {plan.inputs.sessionsPerWeek} buổi mỗi tuần
        </p>
      </header>

      {schemaNotice && (
        <p role="status" className="mb-5 rounded-xl border border-yellow-700 bg-yellow-950/50 px-4 py-3 text-sm text-yellow-100">
          {schemaNotice}
        </p>
      )}
      {stale && (
        <p role="alert" className="mb-5 rounded-xl border border-yellow-700 bg-yellow-950/50 px-4 py-3 text-sm text-yellow-100">
          Phác đồ đã lưu thuộc phiên bản cũ hoặc không đọc được. Hãy tạo lại để dùng công thức mới nhất.
        </p>
      )}
      {plan.warnings.length > 0 && (
        <div role="alert" className="mb-5 space-y-1 rounded-xl border border-yellow-700 bg-yellow-950/50 px-4 py-3 text-sm text-yellow-100">
          {plan.warnings.map((warning, index) => <p key={`${index}-${warning}`}>{warning}</p>)}
        </div>
      )}

      <TrainingCalendar training={plan.training} selectedDays={selectedDays} />
      <section className="mb-8 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 text-sm text-zinc-300">
        <p>Chọn ngày tập có đủ thời gian nghỉ và hồi phục. Lịch được chia theo số buổi và trình độ; hãy điều chỉnh nếu cơ thể chưa phục hồi.</p>
        <Link href="/onboarding?returnTo=training" className="mt-3 inline-block text-emerald-300 underline underline-offset-2">
          Làm lại kế hoạch tập
        </Link>
      </section>
      <ExerciseLibrary training={plan.training} />
    </main>
  );
}
