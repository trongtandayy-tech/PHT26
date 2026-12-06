'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { ExpertPlan } from '@/lib/expertCalculator';
import { parseExpertPlan } from '@/lib/planGuard';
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
  const heroVideoRef = useRef<HTMLVideoElement>(null);
  const [plan, setPlan] = useState<ExpertPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<ExportKind>(null);
  const [stale, setStale] = useState(false); // có dữ liệu nhưng sai version/hình dạng
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      heroVideoRef.current?.pause();
    }
  }, []);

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
      <section className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 text-zinc-100 sm:px-8">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold tracking-wide text-emerald-300">SỐNG KHỎE · KHÔNG GIAN CỦA BẠN</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Bắt đầu hành trình khỏe mạnh</h1>
          </div>
        </header>

        {error && <p role="alert" className="mb-5 rounded-xl border border-red-900 bg-red-950/60 px-4 py-3 text-sm text-red-200">{error}</p>}
        {stale && (
          <p role="alert" className="mb-5 rounded-xl border border-yellow-700 bg-yellow-950/50 px-4 py-3 text-sm text-yellow-100">
            Phác đồ đã lưu thuộc phiên bản cũ hoặc không đọc được. Hãy tạo lại để dùng công thức mới nhất.
          </p>
        )}

        <div id="tong-quan" className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(17rem,0.75fr)]">
          <section className="relative isolate flex min-h-[25rem] overflow-hidden rounded-3xl border border-white/10 bg-zinc-900 shadow-2xl shadow-black/30 sm:min-h-[29rem]">
            <video
              ref={heroVideoRef}
              className="absolute inset-0 -z-20 h-full w-full object-cover"
              autoPlay
              muted
              loop
              playsInline
              aria-hidden="true"
            >
              <source src="/auth/running.mp4" type="video/mp4" />
            </video>
            <div className="absolute inset-0 -z-10 bg-gradient-to-r from-zinc-950 via-zinc-950/85 to-zinc-950/35" />
            <div className="my-auto max-w-2xl p-6 sm:p-10">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300/30 bg-emerald-950/60 px-3 py-1.5 text-xs font-medium text-emerald-200">
                <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
                Bắt đầu theo nhịp độ của bạn
              </span>
              <h2 className="mt-5 max-w-xl text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
                Mỗi bước nhỏ đều đưa bạn đến gần hơn với mục tiêu.
              </h2>
              <p className="mt-4 max-w-lg text-sm leading-6 text-zinc-300 sm:text-base">
                Khám phá không gian tập luyện trước. Khi sẵn sàng, bạn có thể tạo kế hoạch phù hợp với mục tiêu và lịch sinh hoạt của mình.
              </p>
              <Link
                href="/onboarding"
                className="mt-7 inline-flex items-center justify-center rounded-xl bg-emerald-400 px-5 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200"
              >
                {stale ? 'Tạo lại kế hoạch' : 'Tạo kế hoạch cá nhân'}
              </Link>
            </div>
          </section>

          <aside className="rounded-3xl border border-zinc-800 bg-zinc-900/75 p-6 sm:p-7">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-yellow-300">Lộ trình bắt đầu</p>
            <h2 className="mt-2 text-xl font-semibold">Bạn sẽ chủ động chọn</h2>
            <ol className="mt-6 space-y-5">
              {[
                ['01', 'Mục tiêu', 'Tăng cơ, giảm mỡ hoặc duy trì thể trạng.'],
                ['02', 'Nhịp tập', 'Chọn số buổi phù hợp với thời gian của bạn.'],
                ['03', 'Thông tin cần thiết', 'Chỉ nhập dữ liệu cơ thể khi muốn tạo kế hoạch cá nhân.'],
                ['04', 'Dinh dưỡng', 'Ghi món ăn và xem ước tính calo theo khẩu phần.'],
              ].map(([number, title, description]) => (
                <li key={number} className="flex gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-800 text-xs font-semibold text-emerald-300">
                    {number}
                  </span>
                  <div>
                    <h3 className="text-sm font-medium text-zinc-100">{title}</h3>
                    <p className="mt-1 text-xs leading-5 text-zinc-400">{description}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-6 border-t border-zinc-800 pt-4 text-xs leading-5 text-zinc-500">
              <p>Bạn chưa có phác đồ nào.</p>
              <p className="mt-1">Có thể bắt đầu khi sẵn sàng; dữ liệu cá nhân có thể được xóa trong trang phác đồ.</p>
            </div>
          </aside>
        </div>

        <section className="mt-7" aria-labelledby="dashboard-features">
          <div className="mb-4">
            <h2 id="dashboard-features" className="text-lg font-semibold">Một nơi cho cả hành trình</h2>
            <p className="mt-1 text-sm text-zinc-400">Bạn có thể ghi món ăn ngay; lịch tập sẽ được sắp sau khi tạo kế hoạch cá nhân.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {[
              ['Tập luyện', 'Lịch tuần và thư viện bài tập được sắp xếp theo kế hoạch của bạn.', 'border-t-emerald-400'],
              ['Dinh dưỡng', 'Ghi món ăn, khẩu phần và xem ước tính calo theo ngày.', 'border-t-yellow-400'],
              ['Theo dõi tiến độ', 'Xem lại kế hoạch và điều chỉnh khi mục tiêu thay đổi.', 'border-t-sky-400'],
            ].map(([title, description, accent]) => (
              <article key={title} className={`rounded-2xl border border-zinc-800 border-t-2 bg-zinc-900/55 p-5 ${accent}`}>
                <h3 className="font-medium text-zinc-100">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-zinc-400">{description}</p>
                {title === 'Tập luyện' && (
                  <Link href="/training" className="mt-3 inline-block text-sm text-emerald-300 underline underline-offset-2">
                    Mở mục lịch tập
                  </Link>
                )}
                {title === 'Dinh dưỡng' && (
                  <Link href="/nutrition" className="mt-3 inline-block text-sm text-emerald-300 underline underline-offset-2">
                    Mở nhật ký dinh dưỡng
                  </Link>
                )}
              </article>
            ))}
          </div>
        </section>

        {stale && (
          <button
            type="button"
            onClick={handleDeleteAll}
            disabled={deleting}
            className="mt-6 text-sm text-red-300 underline underline-offset-2 disabled:opacity-50"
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
  const experienceLabels = { beginner: 'Mới bắt đầu', intermediate: 'Đã có nền tảng', advanced: 'Nâng cao' } as const;

  return (
    <main className="mx-auto w-full max-w-6xl p-4 pb-28 text-zinc-100 sm:p-8 sm:pb-28">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Phác đồ của bạn</h1>
          <p className="text-sm text-zinc-400">
            {goalText} · {experienceLabels[i.experience]} · {i.age} tuổi · {i.weightKg} kg · {i.sessionsPerWeek} buổi/tuần · độ đầy đủ thông tin {plan.confidence.score}%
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
      <Link
        href="/training"
        className="mb-6 inline-flex rounded-lg border border-emerald-800 bg-emerald-950/40 px-4 py-2.5 text-sm font-medium text-emerald-200 transition hover:border-emerald-500"
      >
        Mở lịch tập chi tiết
      </Link>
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
