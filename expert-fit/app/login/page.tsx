'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Đọc ?error=confirm sau khi mount (tránh lệch hydration giữa server và client)
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('error') === 'confirm') {
      setMessage('Liên kết xác nhận không hợp lệ hoặc đã hết hạn. Hãy đăng nhập hoặc đăng ký lại.');
    }
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const supabase = getSupabaseBrowserClient();
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=/onboarding` },
        });
        if (error) throw error;
        if (!data.session) {
          setMessage('Đã gửi email xác nhận. Hãy mở email và bấm vào liên kết để tiếp tục.');
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      const next = new URLSearchParams(window.location.search).get('next') ?? '';
      // Chỉ cho phép đường dẫn nội bộ: chặn `//host` và `/\host` (trình duyệt coi `\` như `/`)
      router.push(/^\/(?![\/\\])[^\\\r\n]*$/.test(next) ? next : '/onboarding');
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Không đăng nhập được.');
    } finally {
      setBusy(false);
    }
  }

  const input =
    'w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-zinc-100 focus:border-yellow-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/40';

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl border border-zinc-800 p-6 text-zinc-100">
        <h1 className="text-xl font-semibold">{mode === 'signin' ? 'Đăng nhập' : 'Tạo tài khoản'}</h1>
        <label className="block text-sm">
          <span className="mb-1.5 block text-zinc-300">Email</span>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={input} autoComplete="email" />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block text-zinc-300">Mật khẩu</span>
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={input}
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
          />
        </label>
        {message && <p role="alert" className="text-sm text-yellow-200">{message}</p>}
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-yellow-400 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-yellow-300 disabled:opacity-50"
        >
          {busy ? 'Đang xử lý…' : mode === 'signin' ? 'Đăng nhập' : 'Tạo tài khoản'}
        </button>
        <button
          type="button"
          onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
          className="w-full text-sm text-zinc-400 hover:text-zinc-200"
        >
          {mode === 'signin' ? 'Chưa có tài khoản? Tạo mới' : 'Đã có tài khoản? Đăng nhập'}
        </button>
      </form>
    </main>
  );
}
