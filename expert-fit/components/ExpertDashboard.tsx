'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { ExpertPlan } from '@/lib/expertCalculator';
import { parseExpertPlan } from '@/lib/planGuard';
import ExerciseLibrary from '@/components/ExerciseLibrary';
import CoachChatbot from '@/components/CoachChatbot';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';
import { exportPlanToCSV, exportPlanToPDF } from '@/utils/exportUtils';

type ExportKind = 'pdf' | 'csv' | null;

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div>
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums text-zinc-100">{value}</dd>
      {sub && <dd className="text-xs text-zinc-500">{sub}</dd>}
    </div>
  );
}

function ExpertCard({
  accent,
  name,
  book,
  children,
}: {
  accent: string; // lớp Tailwind border-top
  name: string;
  book: string;
  children: React.ReactNode;
}) {
  return (
    <article className={`rounded-2xl border border-zinc-800 border-t-4 bg-zinc-900/60 p-5 ${accent}`}>
      <header className="mb-4">
        <h2 className="text-lg font-semibold text-zinc-100">{name}</h2>
        <p className="text-xs text-zinc-500">{book}</p>
      </header>
      {children}
    </article>
  );
}

export default function ExpertDashboard() {
  const [plan, setPlan] = useState<ExpertPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<ExportKind>(null);
  const [stale, setStale] = useState(false); // có dữ liệu nhưng sai version/hình dạng
  const [deleting, setDeleting] = useState(false);

  const loadLatest = useCallback(async (userId: string) => {
    const supabase = getSupabaseBrowserClient();
    const { data, error: qErr } = await supabase
      .from('expert_plans')
      .select('plan')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (qErr) throw new Error(qErr.message);
    if (!data) {
      setPlan(null);
      setStale(false);
      return;
    }
    const parsed = parseExpertPlan(data.plan);
    setPlan(parsed);
    setStale(parsed === null);
  }, []);

    // Tải lần đầu + đồng bộ realtime (RLS vẫn lọc theo người dùng)
  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    (async () => {
      try {
        const { data, error: authErr } = await supabase.auth.getUser();
        if (authErr || !data.user) throw new Error('Bạn cần đăng nhập để xem phác đồ.');
        const uid = data.user.id;
        await loadLatest(uid);
        if (cancelled) return; // đã rời trang trong lúc chờ: không tạo kênh nào

        // Tên kênh duy nhất cho mỗi lần mount: tránh dính lại kênh cũ đã subscribe (StrictMode / điều hướng nhanh)
        const unique = Math.random().toString(36).slice(2);
        channel = supabase
          .channel(`expert_plans:${uid}:${unique}`)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'expert_plans', filter: `user_id=eq.${uid}` },
            () => {
              loadLatest(uid).catch((e) => !cancelled && setError(e.message));
            },
          )
          .subscribe();
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Không tải được dữ liệu.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, [loadLatest]);

  async function handleExport(kind: Exclude<ExportKind, null>) {
    if (!plan || exporting) return;
    setExporting(kind);
    setError(null);
    try {
      if (kind === 'pdf') await exportPlanToPDF(plan);
      else await exportPlanToCSV(plan);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Xuất tệp thất bại.');
    } finally {
      setExporting(null);
    }
  }

  async function handleDeleteAll() {
    if (deleting) return;
    const ok = window.confirm('Xóa toàn bộ hồ sơ và mọi phác đồ đã lưu? Hành động này không thể hoàn tác.');
    if (!ok) return;
    setDeleting(true);
    setError(null);
    try {
      // Một RPC = một giao dịch: xóa cả phác đồ lẫn hồ sơ hoặc không xóa gì
      const supabase = getSupabaseBrowserClient();
      const { error: rpcErr } = await supabase.rpc('delete_my_data');
      if (rpcErr) throw new Error(rpcErr.message);
      setPlan(null);
      setStale(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không xóa được dữ liệu.');
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return <p className="p-8 text-center text-zinc-400" role="status">Đang tải phác đồ…</p>;
  }

  if (!plan) {
    return (
      <section className="mx-auto max-w-md p-8 text-center text-zinc-300">
        {error && <p role="alert" className="mb-4 text-sm text-red-300">{error}</p>}
        <p className="mb-4">
          {stale
            ? 'Phác đồ đã lưu thuộc phiên bản cũ hoặc không đọc được. Hãy tạo lại để dùng công thức mới nhất.'
            : 'Bạn chưa có phác đồ nào.'}
        </p>
        <Link href="/onboarding" className="inline-block rounded-lg bg-yellow-400 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-yellow-300">
          Tạo phác đồ
        </Link>
        {stale && (
          <button
            type="button"
            onClick={handleDeleteAll}
            disabled={deleting}
            className="mt-4 block w-full text-sm text-red-300 underline underline-offset-2 disabled:opacity-50"
          >
            {deleting ? 'Đang xóa…' : 'Hoặc xóa dữ liệu đã lưu'}
          </button>
        )}
      </section>
    );
  }

  const { energy: e, protein: p, training: t, inputs: i } = plan;
  const labels = { bulk: 'Tăng cơ', cut: 'Giảm mỡ', maintain: 'Duy trì' } as const;
  const goalText =
    plan.effectiveGoal === i.goal
      ? labels[i.goal]
      : `${labels[plan.effectiveGoal]} (bạn chọn ${labels[i.goal]}, đã điều chỉnh vì an toàn)`;

  return (
    <main className="mx-auto w-full max-w-6xl p-4 pb-28 text-zinc-100 sm:p-8 sm:pb-28">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Phác đồ của bạn</h1>
          <p className="text-sm text-zinc-400">
            {goalText} · {i.age} tuổi · {i.weightKg} kg · {i.sessionsPerWeek} buổi/tuần · độ đầy đủ thông tin {plan.confidence.score}%
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            disabled={exporting !== null}
            aria-busy={exporting === 'pdf'}
            className="rounded-lg bg-yellow-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-yellow-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {exporting === 'pdf' ? 'Đang tạo PDF…' : 'Tải PDF'}
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            disabled={exporting !== null}
            aria-busy={exporting === 'csv'}
            className="rounded-lg border border-zinc-600 px-4 py-2 text-sm font-medium text-zinc-100 transition hover:border-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/60 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {exporting === 'csv' ? 'Đang xuất CSV…' : 'Xuất CSV'}
          </button>
        </div>
      </header>

      {error && (
        <p role="alert" className="mb-6 rounded-lg border border-red-900 bg-red-950/60 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}

      {plan.warnings.length > 0 && (
        <div role="alert" className="mb-6 space-y-1 rounded-lg border border-yellow-700 bg-yellow-950/50 px-4 py-3 text-sm text-yellow-100">
          {plan.warnings.map((w, k) => <p key={`${k}-${w}`}>{w}</p>)}
        </div>
      )}
      <p className="mb-6 rounded-lg border border-zinc-800 bg-zinc-900/60 px-4 py-3 text-sm text-zinc-300">
        Phác đồ chỉ để tham khảo. Hãy hỏi bác sĩ trước khi áp dụng nếu bạn có bệnh thận, đang mang thai hoặc cho con bú,
        có tiền sử rối loạn ăn uống, hoặc đang điều trị bệnh mạn tính.
      </p>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Huấn luyện */}
        <ExpertCard accent="border-t-yellow-400" name="Huấn luyện" book="Theo nguyên lý của B. Schoenfeld · volume, tần suất, RIR">
          <dl className="mb-4 grid grid-cols-2 gap-4">
            <Stat label="Split" value={t.splitName} />
            <Stat label="Tần suất mỗi nhóm cơ" value={`${t.frequencyPerMuscle}×/tuần`} sub="thấp nhất trong các nhóm" />
            <Stat label="Volume" value={`${t.weeklySetsPerMuscle[0]}–${t.weeklySetsPerMuscle[1]} set`} sub="mỗi nhóm cơ / tuần" />
            <Stat label="RIR" value={t.rir} sub={`${t.repRanges.compound} compound`} />
          </dl>
          <ul className="space-y-1.5 text-sm">
            {t.days.map((d, idx) => (
              <li key={`${d.name}-${idx}`} className="flex justify-between gap-3 border-b border-zinc-800 pb-1.5">
                <span className="font-medium text-zinc-200">{d.name}</span>
                <span className="text-right text-zinc-500">{d.focus.join(', ')}</span>
              </li>
            ))}
          </ul>
          <ul className="mt-4 list-disc space-y-1 pl-4 text-xs text-zinc-400">
            {t.notes.map((n, k) => <li key={`${k}-${n}`}>{n}</li>)}
          </ul>
        </ExpertCard>

        {/* Protein */}
        <ExpertCard accent="border-t-teal-400" name="Protein" book="Theo nguyên lý của S. Phillips · ngưỡng theo tuổi, leucine">
          <dl className="mb-4 grid grid-cols-2 gap-4">
            <Stat
              label="Protein mỗi ngày"
              value={`${p.dailyG} g`}
              sub={`${p.dailyPerKg} g/kg × ${p.basisWeightKg} kg`}
            />
            <Stat label="Mỗi bữa" value={`${p.perMealG} g`} sub={`× ${p.mealsPerDay} bữa`} />
            <Stat label="Ngưỡng MPS / bữa" value={`${p.perMealPerKg} g/kg`} sub={p.ageGroup === 'older' ? '≥ 65 tuổi' : '< 65 tuổi'} />
            <Stat label="Leucine / bữa" value={`≥ ${p.leucineThresholdG} g`} />
          </dl>
          <ul className="list-disc space-y-1 pl-4 text-sm text-zinc-300">
            {p.notes.map((n, k) => <li key={`${k}-${n}`}>{n}</li>)}
          </ul>
        </ExpertCard>

        {/* Năng lượng */}
        <ExpertCard accent="border-t-violet-400" name="Năng lượng" book="Theo nguyên lý của E. Helms · macro, tự điều chỉnh">
          <dl className="mb-4 grid grid-cols-2 gap-4">
            <Stat label="Calo mục tiêu" value={`${e.targetKcal}`} sub="kcal / ngày" />
            <Stat label="TDEE" value={`${e.tdee}`} sub={`BMR ${e.bmr} + tập ${e.exerciseKcal} kcal`} />
            <Stat label="Protein / Béo" value={`${e.macros.proteinG} / ${e.macros.fatG} g`} />
            <Stat label="Carb" value={`${e.macros.carbsG} g`} />
          </dl>
          <p className="mb-3 text-sm text-zinc-300">
            Mức điều chỉnh calo thực tế: {e.adjustmentPct}%. Tốc độ cân nặng dự kiến: {e.weeklyChangeKgRange[0]} đến{' '}
            {e.weeklyChangeKgRange[1]} kg/tuần.
          </p>
          <ul className="list-disc space-y-1 pl-4 text-xs text-zinc-400">
            {e.autoregulation.map((n, k) => <li key={`${k}-${n}`}>{n}</li>)}
          </ul>
        </ExpertCard>
      </div>

      <ExerciseLibrary training={t} />

      <footer className="mt-8 space-y-4 border-t border-zinc-800 pt-5 text-xs text-zinc-500">
        <p>
          Các con số là diễn giải của ứng dụng dựa trên nguyên lý trong các tài liệu dưới đây; đây không phải ý kiến
          hay sự bảo chứng của các tác giả.
        </p>
        <ul className="list-disc space-y-0.5 pl-4">
          <li>Schoenfeld, B. — The M.A.X. Muscle Plan (volume, tần suất, RIR).</li>
          <li>Moore, D. R. và cộng sự, 2015 (cùng Phillips, S. M.) — ngưỡng protein mỗi bữa ở người trẻ và người lớn tuổi.</li>
          <li>Helms, E. — The Muscle and Strength Pyramids (năng lượng, macro, tự điều chỉnh).</li>
        </ul>
        <button
          type="button"
          onClick={handleDeleteAll}
          disabled={deleting}
          className="rounded-lg border border-red-900 px-3 py-2 text-red-300 transition hover:bg-red-950 disabled:opacity-50"
        >
          {deleting ? 'Đang xóa…' : 'Xóa toàn bộ dữ liệu của tôi'}
        </button>
      </footer>

      {/* Khung chat nổi (fixed): truyền phác đồ hiện tại để AI có đủ ngữ cảnh */}
      <CoachChatbot planData={plan} />
    </main>
  );
}
