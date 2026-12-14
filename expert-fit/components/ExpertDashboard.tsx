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
    <div className="rounded-xl bg-[#FAF8F4] p-3 ring-1 ring-[#ECE7DD]">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-lg font-bold tabular-nums text-slate-800">{value}</dd>
      {sub && <dd className="mt-0.5 text-xs leading-4 text-slate-500">{sub}</dd>}
    </div>
  );
}

function ExpertCard({
  accent,
  badgeBg,
  badgeText,
  badgeLabel,
  name,
  book,
  children,
}: {
  accent: string;
  badgeBg: string;
  badgeText: string;
  badgeLabel: string;
  name: string;
  book: string;
  children: React.ReactNode;
}) {
  return (
    <article
      className={`rounded-2xl border border-[#E6E1D6] border-t-4 bg-white p-5 shadow-[0_2px_14px_rgba(30,41,59,0.04)] ${accent}`}
    >
      <header className="mb-4">
        <span
          className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeBg} ${badgeText}`}
        >
          {badgeLabel}
        </span>
        <h2 className="mt-2 text-lg font-bold text-slate-800">{name}</h2>
        <p className="text-xs text-slate-500">{book}</p>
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
  const [stale, setStale] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showGlossary, setShowGlossary] = useState(true);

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
        if (cancelled) return;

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
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F4EF] p-8 text-slate-600" role="status">
        Đang tải không gian phác đồ của bạn…
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="min-h-screen w-full bg-[#F6F4EF] text-slate-800">
        <section className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-8">
          <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold tracking-wide text-[#2A7B6F]">SỐNG KHỎE · KHÔNG GIAN CỦA BẠN</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-800 sm:text-3xl">
                Bắt đầu hành trình nhẹ nhàng &amp; bền vững
              </h1>
            </div>
          </header>

          {error && (
            <p role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </p>
          )}
          {stale && (
            <p role="alert" className="mb-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Phác đồ đã lưu thuộc phiên bản cũ hoặc không đọc được. Hãy tạo lại để dùng công thức mới nhất.
            </p>
          )}

          <div id="tong-quan" className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(17rem,0.75fr)]">
            <section className="relative isolate flex min-h-[25rem] overflow-hidden rounded-3xl border border-[#E6E1D6] bg-white shadow-sm sm:min-h-[29rem]">
              <video
                ref={heroVideoRef}
                className="absolute inset-0 -z-20 h-full w-full object-cover opacity-30"
                autoPlay
                muted
                loop
                playsInline
                aria-hidden="true"
              >
                <source src="/auth/running.mp4" type="video/mp4" />
              </video>
              <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#FAF8F4] via-[#FAF8F4]/95 to-[#EAF5F2]/75" />
              <div className="my-auto max-w-2xl p-6 sm:p-10">
                <span className="inline-flex items-center gap-2 rounded-full border border-[#2A7B6F]/25 bg-[#EAF5F2] px-3 py-1.5 text-xs font-semibold text-[#2A7B6F]">
                  <span className="h-2 w-2 rounded-full bg-[#2A7B6F]" aria-hidden="true" />
                  Bắt đầu theo nhịp độ của riêng bạn
                </span>
                <h2 className="mt-5 max-w-xl text-3xl font-bold leading-tight tracking-tight text-slate-800 sm:text-5xl">
                  Mỗi bước nhỏ đều đưa bạn đến gần hơn với cơ thể khỏe mạnh.
                </h2>
                <p className="mt-4 max-w-lg text-sm leading-6 text-slate-600 sm:text-base">
                  Không cần ép bản thân quá mức. Hãy tạo một kế hoạch vừa sức với lịch làm việc và sinh hoạt hằng ngày của bạn.
                </p>
                <Link
                  href="/onboarding"
                  className="mt-7 inline-flex items-center justify-center rounded-xl bg-[#2A7B6F] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#23675D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2A7B6F]/40"
                >
                  {stale ? 'Tạo lại kế hoạch' : 'Tạo kế hoạch cá nhân'}
                </Link>
              </div>
            </section>

            <aside className="rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-sm sm:p-7">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#C86D51]">Lộ trình bắt đầu</p>
              <h2 className="mt-2 text-xl font-bold text-slate-800">4 bước đơn giản</h2>
              <ol className="mt-6 space-y-5">
                {[
                  ['01', 'Mục tiêu', 'Tăng cơ, giảm mỡ hoặc duy trì thể trạng.'],
                  ['02', 'Nhịp tập', 'Chọn số buổi phù hợp với thời gian rảnh.'],
                  ['03', 'Chỉ số cơ thể', 'Xem ngay đánh giá BMI và nhu cầu năng lượng.'],
                  ['04', 'Dinh dưỡng', 'Ghi món ăn và theo dõi calo nhẹ nhàng.'],
                ].map(([number, title, description]) => (
                  <li key={number} className="flex gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EAF5F2] text-xs font-bold text-[#2A7B6F]">
                      {number}
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
                      <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </aside>
          </div>

          {stale && (
            <button
              type="button"
              onClick={handleDeleteAll}
              disabled={deleting}
              className="mt-6 text-sm font-medium text-rose-600 underline underline-offset-2 disabled:opacity-50"
            >
              {deleting ? 'Đang xóa…' : 'Hoặc xóa dữ liệu đã lưu'}
            </button>
          )}
        </section>
      </div>
    );
  }

  const { energy: e, protein: p, training: t, inputs: i } = plan;
  const labels = { bulk: 'Tăng cơ', cut: 'Giảm mỡ', maintain: 'Duy trì' } as const;
  const goalText =
    plan.effectiveGoal === i.goal
      ? labels[i.goal]
      : `${labels[plan.effectiveGoal]} (bạn chọn ${labels[i.goal]}, đã điều chỉnh vì an toàn)`;
  const experienceLabels = { beginner: 'Mới bắt đầu', intermediate: 'Đã có nền tảng', advanced: 'Nâng cao' } as const;
  const preSleepG = Math.round(p.basisWeightKg * 0.5);

  return (
    <div className="min-h-screen w-full bg-[#F6F4EF] text-slate-800">
      <main className="mx-auto w-full max-w-6xl p-4 pb-28 sm:p-8 sm:pb-28">
        {/* Dải động viên tinh thần dịu mắt */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCEAE5] bg-[#EAF5F2]/80 px-4 py-3 text-sm text-[#1F5C53]">
          <p>
            <span className="font-semibold">Nhịp độ vừa sức:</span> Bạn không cần hoàn hảo 100% mỗi ngày — chỉ cần duy trì đều đặn theo đúng lịch bên dưới.
          </p>
          <button
            type="button"
            onClick={() => setShowGlossary((v) => !v)}
            className="shrink-0 rounded-lg border border-[#2A7B6F]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#2A7B6F] transition hover:bg-[#2A7B6F] hover:text-white"
          >
            {showGlossary ? 'Ẩn giải thích thuật ngữ' : 'Giải thích dễ hiểu: 1RM, 65–85% là gì?'}
          </button>
        </div>

        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-800 sm:text-3xl">Phác đồ cá nhân của bạn</h1>
            <p className="mt-1 text-sm text-slate-600">
              {goalText} · {experienceLabels[i.experience]} · {i.age} tuổi · {i.weightKg} kg · {i.sessionsPerWeek} buổi/tuần
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/training"
              className="rounded-xl bg-[#2A7B6F] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#23675D]"
            >
              Mở lịch tập chi tiết
            </Link>
            <button
              type="button"
              onClick={() => handleExport('pdf')}
              disabled={exporting !== null}
              aria-busy={exporting === 'pdf'}
              className="rounded-xl border border-[#D8D1C3] bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-[#FAF8F4] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {exporting === 'pdf' ? 'Đang tạo PDF…' : 'Tải PDF'}
            </button>
            <button
              type="button"
              onClick={() => handleExport('csv')}
              disabled={exporting !== null}
              aria-busy={exporting === 'csv'}
              className="rounded-xl border border-[#D8D1C3] bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-[#FAF8F4] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {exporting === 'csv' ? 'Đang xuất CSV…' : 'Xuất CSV'}
            </button>
          </div>
        </header>

        {error && (
          <p role="alert" className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </p>
        )}
        {plan.warnings.length > 0 && (
          <div
            role="alert"
            className="mb-6 space-y-1 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            {plan.warnings.map((w, k) => (
              <p key={`${k}-${w}`}>{w}</p>
            ))}
          </div>
        )}

        {/* Bảng giải thích thuật ngữ đời thường (có thể bật/tắt) */}
        {showGlossary && (
          <section
            aria-label="Giải thích thuật ngữ dễ hiểu"
            className="mb-6 rounded-2xl border border-[#E6E1D6] bg-white p-5 shadow-[0_2px_12px_rgba(30,41,59,0.03)]"
          >
            <h2 className="text-sm font-bold text-slate-800">Giải thích nhanh các ký hiệu (đọc 30 giây là hiểu ngay)</h2>
            <div className="mt-3 grid gap-3 text-xs leading-5 text-slate-600 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl bg-[#FAF8F4] p-3">
                <p className="font-bold text-[#2A7B6F]">1RM (Sức tối đa 1 lần) là gì?</p>
                <p className="mt-1">
                  Là mức tạ nặng nhất bạn chỉ nâng đúng kỹ thuật được <strong>đúng 1 lần duy nhất</strong> rồi không nâng nổi lần thứ 2.
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF8F4] p-3">
                <p className="font-bold text-[#2A7B6F]">65–85% 1RM nghĩa là chọn tạ sao?</p>
                <p className="mt-1">
                  Là mức tạ vừa sức để bạn thực hiện được <strong>6–12 lần (rep)</strong> liên tiếp; 2–3 lần cuối thấy cơ mỏi rõ nhưng vẫn giữ đúng dáng, không cần gồng đến kiệt sức.
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF8F4] p-3">
                <p className="font-bold text-[#C86D51]">Set (Hiệp) &amp; Rep (Lần lặp)</p>
                <p className="mt-1">
                  Ví dụ <em>3 set × 10 rep</em> nghĩa là nâng tạ 10 lần (xong 1 hiệp), nghỉ 60–90 giây, rồi lặp lại đủ 3 hiệp như vậy.
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF8F4] p-3">
                <p className="font-bold text-[#3A6EA5]">BMR &amp; TDEE là gì?</p>
                <p className="mt-1">
                  <strong>BMR</strong> là calo cơ thể tự đốt để duy trì sự sống khi nằm nghỉ. <strong>TDEE</strong> là tổng calo bạn tiêu hao cả ngày (gồm cả đi lại và tập luyện).
                </p>
              </div>
            </div>
          </section>
        )}

        <div className="grid gap-5 lg:grid-cols-3">
          {/* Card 1: Huấn luyện — B. Schoenfeld */}
          <ExpertCard
            accent="border-t-[#2A7B6F]"
            badgeBg="bg-[#EAF5F2]"
            badgeText="text-[#2A7B6F]"
            badgeLabel="Vận động & Tăng cơ"
            name="Lịch & Cách tập luyện"
            book="Theo M.A.X. Muscle Periodization (B. Schoenfeld)"
          >
            <dl className="mb-4 grid grid-cols-2 gap-3">
              <Stat label="Kiểu chia buổi" value={t.splitName} sub="Chia nhóm cơ theo ngày" />
              <Stat
                label="Số lần tập / nhóm cơ"
                value={`${t.frequencyPerMuscle} lần/tuần`}
                sub="Nghỉ tối thiểu 48h cùng nhóm cơ"
              />
              <Stat
                label="Tổng số hiệp (Set)"
                value={`${t.weeklySetsPerMuscle[0]}–${t.weeklySetsPerMuscle[1]} hiệp`}
                sub="Khoảng 6–12 hiệp/nhóm cơ/buổi"
              />
              <Stat
                label="Mức tạ khuyến nghị"
                value="65–85% 1RM"
                sub="Nâng 6–12 lần/hiệp · nghỉ 60–90s"
              />
            </dl>

            <ul className="space-y-1.5 text-sm">
              {t.days.map((d, idx) => (
                <li
                  key={`${d.name}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-lg bg-[#FAF8F4] px-3 py-2"
                >
                  <span className="font-semibold text-slate-800">{d.name}</span>
                  <span className="text-right text-xs text-slate-600">{d.focus.join(', ')}</span>
                </li>
              ))}
            </ul>

            <ul className="mt-4 list-disc space-y-2 pl-4 text-xs leading-5 text-slate-600">
              <li>
                <strong>Giai đoạn xây cơ chính (~10 tuần):</strong> Chọn mức tạ 65–85% sức tối đa để nâng 6–12 lần/hiệp, nghỉ 60–90 giây giữa các hiệp.
              </li>
              <li>
                <strong>Tăng tạ bậc thang (Step Loading):</strong> Tuần 1 tập 10–12 lần → Tuần 2 tăng nhẹ tạ tập 8–10 lần → Tuần 3 tăng tiếp tập 6–8 lần → Tuần 4 hạ tạ nhẹ (~50% 1RM, 15+ lần thoải mái) để khớp và thần kinh hồi phục.
              </li>
              <li>
                <strong>Đổi gió chu kỳ (nếu tập lâu dài):</strong> Có thể xen chu kỳ sức mạnh (~8 tuần: tạ nặng 90+% 1RM, 1–5 lần, nghỉ 3 phút) và chu kỳ sức bền cơ (~4 tuần: tạ nhẹ 50–60% 1RM, 15–20 lần, nghỉ ≤30 giây).
              </li>
              <li>
                <strong>Cardio không làm mất cơ:</strong> Đi bộ nhanh/đạp xe 30–45 phút ở mức vừa phải (vẫn nói được câu ngắn, 60–70% nhịp tim tối đa) hoặc HIIT 15–20 phút. Ưu tiên đạp xe hơn chạy bộ.
              </li>
              {t.frequencyPerMuscle < 2 && (
                <li className="text-amber-800">
                  Mỗi nhóm cơ hiện chỉ tập 1 lần/tuần — nếu sắp xếp được 3–4 buổi/tuần, cơ sẽ nhận kích thích đều đặn hơn sau mỗi 48 giờ.
                </li>
              )}
              {i.sessionsPerWeek > 6 && (
                <li>Buổi thứ 7 nên dành để đi bộ thư giãn hoặc nghỉ ngơi hoàn toàn để cơ thể phục hồi.</li>
              )}
            </ul>
          </ExpertCard>

          {/* Card 2: Protein — S. M. Phillips (2014) */}
          <ExpertCard
            accent="border-t-[#C86D51]"
            badgeBg="bg-[#FDF3EE]"
            badgeText="text-[#C86D51]"
            badgeLabel="Nuôi dưỡng cơ bắp"
            name="Chất đạm (Protein)"
            book="Theo S. M. Phillips (Sports Med, 2014)"
          >
            <dl className="mb-4 grid grid-cols-2 gap-3">
              <Stat
                label="Tổng đạm mỗi ngày"
                value={`${p.dailyG} g`}
                sub={`${p.dailyPerKg} g/kg × ${p.basisWeightKg} kg`}
              />
              <Stat
                label="Mỗi bữa chính (cách ~4h)"
                value={`khoảng ${p.perMealG} g`}
                sub="0,25 g/kg · bật tổng hợp cơ"
              />
              <Stat
                label="Bữa nhẹ trước khi ngủ"
                value={`khoảng ${preSleepG} g`}
                sub="0,50 g/kg · giữ cơ suốt đêm"
              />
              <Stat
                label="Mức chuẩn khi giảm mỡ"
                value="1,3–1,8 g/kg"
                sub="Giảm bớt dầu mỡ, giữ tinh bột"
              />
            </dl>

            <ul className="list-disc space-y-2 pl-4 text-xs leading-5 text-slate-600">
              <li>
                <strong>Chia đều mỗi 4 tiếng:</strong> Mỗi bữa ăn khoảng <strong>{p.perMealG} g đạm</strong> (0,25 g/kg — tương đương ~75 g ức gà/thịt nạc hoặc 2–3 quả trứng) giúp cơ thể tổng hợp cơ mới hiệu quả nhất. Tránh ăn vặt lắt nhắt liên tục.
              </li>
              <li>
                <strong>Bữa trước khi ngủ:</strong> Bổ sung khoảng <strong>{preSleepG} g đạm</strong> (gấp đôi bữa thường, ví dụ sữa chua Hy Lạp hoặc sữa giàu đạm) giúp hạn chế mất cơ trong lúc ngủ.
              </li>
              <li>
                <strong>Không cần nhồi quá nhiều đạm:</strong> Mức 1,3–1,8 g/kg/ngày đã đủ bảo vệ cơ bắp; ăn vượt quá 2,5 g/kg/ngày chưa có bằng chứng giúp tăng cơ thêm.
              </li>
              <li>
                <strong>Khi giảm mỡ vẫn giữ sức đi tập:</strong> Ưu tiên cắt giảm bớt dầu mỡ/chất béo trước, giữ lại tinh bột (cơm, khoai, yến mạch) để buổi tập không bị uể oải.
              </li>
            </ul>
          </ExpertCard>

          {/* Card 3: Năng lượng & Hành vi — E. Helms (Sample) */}
          <ExpertCard
            accent="border-t-[#3A6EA5]"
            badgeBg="bg-[#EEF4FA]"
            badgeText="text-[#3A6EA5]"
            badgeLabel="Cân bằng & Thói quen"
            name="Năng lượng & Thói quen"
            book="Theo Tháp Dinh Dưỡng E. Helms & ước tính TDEE"
          >
            <dl className="mb-4 grid grid-cols-2 gap-3">
              <Stat
                label="Calo mục tiêu / ngày"
                value={`${e.targetKcal} kcal`}
                sub="Thoải mái trong biên độ ±100"
              />
              <Stat
                label="Tiêu hao ước tính (TDEE)"
                value={`${e.tdee} kcal`}
                sub={`Nền ${e.bmr} + tập ${e.exerciseKcal} kcal/ngày`}
              />
              <Stat
                label="Đạm / Chất béo"
                value={`${e.macros.proteinG} / ${e.macros.fatG} g`}
                sub="Xây cơ & cân bằng nội tiết"
              />
              <Stat
                label="Tinh bột (Carb)"
                value={`${e.macros.carbsG} g`}
                sub="Nguồn năng lượng chính"
              />
            </dl>

            <p className="mb-3 rounded-xl bg-[#EEF4FA]/70 px-3 py-2 text-xs font-medium text-slate-700">
              Điều chỉnh calo: <strong>{e.adjustmentPct}%</strong> · Tốc độ cân nặng dự kiến:{' '}
              <strong>
                {e.weeklyChangeKgRange[0]} đến {e.weeklyChangeKgRange[1]} kg/tuần
              </strong>
            </p>

            <ul className="list-disc space-y-2 pl-4 text-xs leading-5 text-slate-600">
              <li>
                <strong>Đừng buồn vì cân nặng dao động từng ngày:</strong> Hãy cân mỗi sáng và lấy <strong>trung bình cộng của cả 7 ngày</strong> để thấy tiến triển thật.
              </li>
              <li>
                <strong>Linh hoạt 3 mức độ để không bị stress:</strong> Tốt nhất là đúng đủ 3 nhóm chất (±10–20 g); Khá là đủ đạm + tổng calo ±100 kcal; hôm nào bận chỉ cần giữ tổng calo ±100 kcal.
              </li>
              <li>
                <strong>Quy tắc &ldquo;vay mượn&rdquo; 20%:</strong> Hôm nay đi ăn tiệc với đồng nghiệp lỡ ăn dư, hôm sau bạn có thể bớt nhẹ tối đa 20% calo (hoặc canh tổng cả tuần 7 ngày).
              </li>
              <li>
                <strong>Rau xanh &amp; trái cây:</strong> Ăn ít nhất 1 phần rau hoặc trái cây cho mỗi 1.000 kcal nạp vào để cơ thể nhẹ nhàng, đủ chất xơ.
              </li>
            </ul>
          </ExpertCard>
        </div>

        <footer className="mt-8 space-y-3 rounded-2xl border border-[#E6E1D6] bg-white p-5 text-xs leading-5 text-slate-500">
          <p className="font-medium text-slate-600">
            Lưu ý sức khỏe &amp; nguồn tham khảo: Phác đồ chỉ mang tính tham khảo. Hãy hỏi ý kiến bác sĩ nếu bạn có bệnh thận, mang thai/cho con bú hoặc bệnh mạn tính. Công thức BMR (Mifflin-St Jeor) và TDEE là ước tính khởi điểm của ứng dụng.
          </p>
          <ul className="list-disc space-y-0.5 pl-4">
            <li>Schoenfeld, B. — M.A.X. Muscle: Periodizing the Ultimate Muscle-Building Program.</li>
            <li>Phillips, S. M. (2014) — A Brief Review of Higher Dietary Protein Diets in Weight Loss: A Focus on Athletes.</li>
            <li>Helms, E., Valdez, A., &amp; Morgan, A. — The Muscle and Strength Pyramid: Nutrition (Sample v1.0).</li>
          </ul>
          <div className="pt-2">
            <button
              type="button"
              onClick={handleDeleteAll}
              disabled={deleting}
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-medium text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
            >
              {deleting ? 'Đang xóa…' : 'Xóa toàn bộ dữ liệu của tôi'}
            </button>
          </div>
        </footer>

        <CoachChatbot planData={plan} />
      </main>
    </div>
  );
}