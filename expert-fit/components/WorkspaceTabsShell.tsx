'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import SignOutButton from '@/components/SignOutButton';

const WORKSPACE_TABS = [
  { id: 'dashboard', title: 'Tổng quan', href: '/dashboard' },
  { id: 'training', title: 'Lịch tập', href: '/training' },
  { id: 'onboarding', title: 'Kế hoạch cá nhân', href: '/onboarding' },
  { id: 'nutrition', title: 'Dinh dưỡng', href: '/nutrition' },
] as const;

type WorkspaceTabId = (typeof WORKSPACE_TABS)[number]['id'];
const STORAGE_KEY = 'expert-fit-open-tabs';

function getTabId(pathname: string): WorkspaceTabId | null {
  return WORKSPACE_TABS.find((tab) => tab.href === pathname)?.id ?? null;
}

function isWorkspaceTab(value: unknown): value is WorkspaceTabId {
  return typeof value === 'string' && WORKSPACE_TABS.some((tab) => tab.id === value);
}

function getTab(id: WorkspaceTabId) {
  return WORKSPACE_TABS.find((tab) => tab.id === id)!;
}

export default function WorkspaceTabsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const activeTab = useMemo(() => getTabId(pathname), [pathname]);
  const [openTabs, setOpenTabs] = useState<WorkspaceTabId[]>([]);
  const [ready, setReady] = useState(false);
  const [canGoBack, setCanGoBack] = useState(false);

  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '[]');
      const restored = Array.isArray(saved) ? saved.filter(isWorkspaceTab) : [];
      setOpenTabs(Array.from(new Set(restored)));
    } catch {
      setOpenTabs([]);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready || !activeTab) return;
    setOpenTabs((current) => [...current.filter((id) => id !== activeTab), activeTab]);
  }, [activeTab, ready]);

  useEffect(() => {
    if (!ready) return;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(openTabs));
  }, [openTabs, ready]);

  useEffect(() => {
    setCanGoBack(window.history.length > 1);
  }, [pathname]);

  function closeTab(id: WorkspaceTabId) {
    const remaining = openTabs.filter((tabId) => tabId !== id);
    setOpenTabs(remaining);
    if (ready) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(remaining));
    if (activeTab !== id) return;

    const destination = remaining.length ? getTab(remaining[remaining.length - 1]).href : '/';
    router.push(destination);
  }

  function goBack() {
    if (canGoBack) router.back();
    else router.push('/');
  }

  if (!activeTab) return <>{children}</>;

  return (
    <div className="pht-workspace">
      <header className="border-b border-zinc-800 bg-zinc-950/95 px-4 py-3 text-zinc-100">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/" aria-label="PHT Sống Khỏe - Trang chủ" className="mr-1 inline-flex items-center gap-2 rounded-xl p-1.5 transition hover:bg-emerald-950/60">
              <Image
                src="/brand/pht-mascot.png"
                alt=""
                width={42}
                height={42}
                priority
                className="h-10 w-10 rounded-xl bg-white object-cover ring-1 ring-emerald-300/50"
              />
              <span className="hidden text-sm font-bold tracking-wide text-emerald-200 sm:inline">PHT <span className="text-yellow-300">Sống Khỏe</span></span>
            </Link>
            <Link href="/" className="rounded-lg border border-zinc-700 px-3 py-2 text-sm font-medium hover:border-emerald-400">
              Trang chủ
            </Link>
            <button
              type="button"
              onClick={goBack}
              className="rounded-lg border border-zinc-700 px-3 py-2 text-sm font-medium hover:border-emerald-400"
            >
              ← Quay lại
            </button>
          </div>
          <SignOutButton />
        </div>

        <div className="mx-auto mt-3 max-w-6xl">
          <nav aria-label="Mở mục" className="flex flex-wrap gap-2">
            {WORKSPACE_TABS.map((tab) => (
              <Link
                key={tab.id}
                href={tab.href}
                aria-current={activeTab === tab.id ? 'page' : undefined}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  activeTab === tab.id
                    ? 'bg-emerald-400 text-zinc-950'
                    : 'border border-zinc-700 text-zinc-300 hover:border-emerald-400'
                }`}
              >
                {tab.title}
              </Link>
            ))}
          </nav>

          <nav aria-label="Các tab đang mở" className="mt-3 flex min-h-9 flex-wrap items-center gap-2">
            {openTabs.map((id) => {
              const tab = getTab(id);
              return (
                <div
                  key={id}
                  className={`flex items-center rounded-lg border text-sm ${
                    activeTab === id ? 'border-emerald-500/60 bg-emerald-950/50' : 'border-zinc-800 bg-zinc-900/60'
                  }`}
                >
                  <Link href={tab.href} aria-current={activeTab === id ? 'page' : undefined} className="px-3 py-1.5">
                    {tab.title}
                  </Link>
                  <button
                    type="button"
                    aria-label={`Đóng tab ${tab.title}`}
                    onClick={() => closeTab(id)}
                    className="rounded-r-lg px-2 py-1.5 text-zinc-400 hover:bg-red-950 hover:text-red-200"
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </nav>
        </div>
      </header>
      {children}
    </div>
  );
}
