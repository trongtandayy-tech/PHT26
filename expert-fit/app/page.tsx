import Link from 'next/link';
import Image from 'next/image';
import HomeNavigation from '@/components/HomeNavigation';

export default function RootPage() {
  return (
    <main className="dashboard-shell min-h-screen px-4 py-6 text-zinc-100 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-3 text-lg font-bold tracking-wide text-emerald-200">
            <Image
              src="/brand/pht-mascot.png"
              alt=""
              width={48}
              height={48}
              priority
              className="h-11 w-11 rounded-xl bg-white object-cover ring-1 ring-emerald-300/50"
            />
            <span>PHT <span className="text-yellow-300">Sống Khỏe</span></span>
          </Link>
          <HomeNavigation />
        </header>

        <section className="mt-12 grid min-h-[26rem] items-center gap-8 overflow-hidden rounded-3xl border border-emerald-300/20 bg-[radial-gradient(ellipse_at_80%_10%,rgba(34,197,94,.24),transparent_45%),radial-gradient(ellipse_at_10%_90%,rgba(14,165,233,.14),transparent_40%),linear-gradient(135deg,#10351a,#07130b)] p-7 shadow-2xl shadow-emerald-950/30 sm:mt-16 sm:p-12 lg:grid-cols-[1.3fr_.7fr]">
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
              <Link key={title} href={href} className="rounded-2xl border border-emerald-300/20 bg-emerald-950/45 p-5 transition hover:border-emerald-400/70 hover:bg-emerald-950/70">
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
