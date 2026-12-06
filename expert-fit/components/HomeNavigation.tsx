'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import SignOutButton from '@/components/SignOutButton';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';

export default function HomeNavigation() {
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return;

    const client = getSupabaseBrowserClient();
    let active = true;
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      if (active) setAuthenticated(Boolean(session));
    });

    void client.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error('Không thể kiểm tra phiên đăng nhập trên trang chủ:', error.message);
        return;
      }
      if (active) setAuthenticated(Boolean(data.session));
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return (
    <nav aria-label="Điều hướng trang chủ" className="flex flex-wrap items-center gap-3 text-sm">
      {authenticated && <SignOutButton />}
      <Link href="/training" className="text-zinc-300 hover:text-emerald-300">Lịch tập</Link>
      <Link href="/nutrition" className="text-zinc-300 hover:text-emerald-300">Dinh dưỡng</Link>
    </nav>
  );
}
