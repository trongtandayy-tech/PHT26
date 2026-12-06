/** Đổi OAuth/email confirmation `code` (PKCE) thành phiên đăng nhập. */
import { NextResponse, type NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const nextParam = searchParams.get('next') ?? '/';
  const provider = searchParams.get('provider');
  // Chỉ cho phép đường dẫn nội bộ
  const next = /^\/(?![\/\\])[^\\\r\n]*$/.test(nextParam) ? nextParam : '/';
  const isPasswordReset = next === '/reset-password';
  const errorRedirect = new URL(isPasswordReset ? '/forgot-password' : '/login', origin);
  errorRedirect.searchParams.set(
    'error',
    provider === 'google' ? 'oauth' : isPasswordReset ? 'reset' : 'confirm',
  );

  if (code) {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll: () => cookieStore.getAll(),
          setAll: (list) => list.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
        },
      },
    );
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }
  return NextResponse.redirect(errorRedirect);
}
