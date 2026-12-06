import Link from 'next/link';
import HomeNavigation from '@/components/HomeNavigation';

export default function RootPage() {
  return (
    <main className="dashboard-shell min-h-screen px-4 py-6 text-zinc-100 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="text-lg font-bold tracking-wide text-emerald-300">Sống Khỏe</Link>
          <HomeNavigation />
        </header>

        <section className="mt-12 grid min-h-[26rem] items-center gap-8 overflow-hidden rounded-3xl border border-white/10 bg-[radial-gradient(ellipse_at_80%_10%,rgba(34,197,94,.17),transparent_45%),linear-gradient(135deg,#18181b,#09090b)] p-7 sm:mt-16 sm:p-12 lg:grid-cols-[1.3fr_.7fr]">
          <div>
            <p className="text-sm font-semibold tracking-[0.18em] text-emerald-300">EXPERT FIT · SỐNG KHỎE</p>
            <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">
              Khỏe hơn mỗi ngày, theo cách phù hợp với bạn.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-zinc-300">
              Xem lịch tập theo trình độ, khám phá bài tập và ghi lại dinh dưỡng trong một không gian cá nhân.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/dashboard" className="rounded-xl bg-emerald-400 px-5 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-300">
                Vào khu vực cá nhân
              </Link>
            </div>
          </div>
          <aside className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            {[
              ['Tập luyện', 'Lịch theo ngày, mục tiêu và trình độ.', '/training'],
              ['Dinh dưỡng', 'Ước tính calo từ khẩu phần đã ghi.', '/nutrition'],
            ].map(([title, description, href]) => (
              <Link key={title} href={href} className="rounded-2xl border border-zinc-700/80 bg-zinc-950/70 p-5 transition hover:border-emerald-500/70">
                <h2 className="font-semibold">{title}</h2>
                <p className="mt-2 text-sm leading-6 text-zinc-400">{description}</p>
                <span className="mt-3 inline-block text-sm text-emerald-300">Khám phá →</span>
              </Link>
            ))}
          </aside>
        </section>

        <p className="mt-6 text-center text-xs text-zinc-500">
          Nội dung tập luyện và dinh dưỡng chỉ mang tính tham khảo, không thay thế tư vấn chuyên gia y tế.
          {' '}
          <Link href="/privacy" className="text-emerald-300 underline underline-offset-2">Quyền riêng tư</Link>
        </p>
      </div>
    </main>
  );
}
