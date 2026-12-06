'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';
import styles from './login.module.css';

interface ApiErrorPayload {
  error?: string;
  code?: string;
  requestId?: string;
  detail?: string;
}

function apiErrorMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const result = payload as ApiErrorPayload;
  const message = result.error ?? fallback;
  const diagnostic = [
    result.code && `mã lỗi: ${result.code}`,
    result.requestId && `yêu cầu: ${result.requestId}`,
    result.detail,
  ].filter(Boolean).join('; ');
  return diagnostic ? `${message} (${diagnostic})` : message;
}

export default function LoginPage() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [verificationEmail, setVerificationEmail] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      videoRef.current?.pause();
    }

    const error = new URLSearchParams(window.location.search).get('error');
    if (error === 'confirm') {
      setMessage('Liên kết xác nhận không hợp lệ hoặc đã hết hạn. Hãy đăng nhập hoặc đăng ký lại.');
    } else if (error === 'oauth') {
      setMessage('Đăng nhập bằng Google không thành công. Vui lòng thử lại.');
    } else if (new URLSearchParams(window.location.search).get('password-reset') === 'success') {
      setMessage('Mật khẩu đã được cập nhật. Bạn có thể đăng nhập bằng mật khẩu mới.');
    }
  }, []);

  async function signInWithGoogle() {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const nextParam = new URLSearchParams(window.location.search).get('next') ?? '';
      const next = /^\/(?![\/\\])[^\\\r\n]*$/.test(nextParam) ? nextParam : '/';
      const redirectTo = new URL('/auth/callback', window.location.origin);
      redirectTo.searchParams.set('next', next);
      redirectTo.searchParams.set('provider', 'google');
      const { error } = await getSupabaseBrowserClient().auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: redirectTo.toString() },
      });
      if (error) throw error;
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Không đăng nhập được bằng Google.');
      setBusy(false);
    }
  }

  function redirectAfterAuth() {
    const next = new URLSearchParams(window.location.search).get('next') ?? '';
    // Chỉ cho phép đường dẫn nội bộ: chặn `//host` và `/\host` (trình duyệt coi `\` như `/`)
    router.push(/^\/(?![\/\\])[^\\\r\n]*$/.test(next) ? next : '/');
    router.refresh();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const supabase = getSupabaseBrowserClient();
      if (mode === 'signup') {
        if (password !== confirmPassword) {
          setMessage('Mật khẩu xác nhận không khớp.');
          return;
        }
        const response = await fetch('/api/auth/send-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: email.trim(),
            password,
            user_metadata: {
              full_name: fullName.trim(),
              phone: phone.trim(),
              date_of_birth: dateOfBirth,
            },
          }),
        });
        const result = await response.json().catch(() => null);
        if (!response.ok) throw new Error(apiErrorMessage(result, 'Không gửi được mã xác thực.'));
        setVerificationEmail(email.trim().toLowerCase());
        setOtp('');
        setMessage(result.message ?? 'Mã xác thực đã được gửi.');
        return;
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      redirectAfterAuth();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Không đăng nhập được.');
    } finally {
      setBusy(false);
    }
  }

  async function verifySignupOtp(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !verificationEmail) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: verificationEmail, otp }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(apiErrorMessage(result, 'Không xác minh được mã.'));
      const { error } = await getSupabaseBrowserClient().auth.signInWithPassword({
        email: verificationEmail,
        password,
      });
      if (error) {
        setVerificationEmail(null);
        setMode('signin');
        setMessage('Email đã xác minh. Hãy đăng nhập bằng mật khẩu vừa đăng ký.');
        return;
      }
      redirectAfterAuth();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Không xác minh được mã.');
    } finally {
      setBusy(false);
    }
  }

  async function resendSignupOtp() {
    if (busy || !verificationEmail) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: verificationEmail }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(apiErrorMessage(result, 'Không gửi lại được mã xác nhận.'));
      setMessage(result.message ?? 'Mã xác thực đã được gửi lại.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Không gửi lại được mã xác nhận.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <section className={styles.visual} aria-label="Sống Khoẻ">
          <video
            ref={videoRef}
            className={styles.video}
            autoPlay
            muted
            loop
            playsInline
            poster="/auth/bg.png"
            aria-hidden="true"
          >
            <source src="/auth/running.mp4" type="video/mp4" />
          </video>
          <div className={styles.visualShade} />
          <div className={styles.visualCopy}>
            <span className={styles.visualBrand}>Sống Khoẻ</span>
            <h2 className={styles.visualTitle}>Bắt đầu hành trình khỏe mạnh của bạn</h2>
            <p className={styles.visualText}>Tập luyện và dinh dưỡng phù hợp, từng ngày một.</p>
          </div>
        </section>

        <section className={styles.panel}>
          <form
            onSubmit={verificationEmail ? verifySignupOtp : submit}
            className={styles.panelInner}
          >
            <a className={styles.brand} href="/">Sống Khoẻ</a>
            {verificationEmail ? (
              <>
                <h1 className={styles.heading}>Nhập mã xác thực</h1>
                <p className={styles.sub}>Mã 6 số đã được gửi đến {verificationEmail}.</p>
                <label className={styles.label}>
                  <span className={styles.labelText}>Mã OTP</span>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className={styles.input}
                    aria-label="Mã xác nhận"
                  />
                </label>
                {message && <p role="alert" className={styles.message}>{message}</p>}
                <button type="submit" disabled={busy || otp.length !== 6} className={styles.primaryButton}>
                  {busy ? 'Đang xác minh…' : 'Xác minh email'}
                </button>
                <button type="button" onClick={resendSignupOtp} disabled={busy} className={styles.textButton}>
                  Gửi lại mã
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVerificationEmail(null);
                    setOtp('');
                    setMessage(null);
                  }}
                  disabled={busy}
                  className={styles.textButton}
                >
                  Quay lại đăng ký
                </button>
              </>
            ) : (
              <>
                <h1 className={styles.heading}>{mode === 'signin' ? 'Chào mừng trở lại' : 'Tạo tài khoản mới'}</h1>
                <p className={styles.sub}>
                  {mode === 'signin'
                    ? 'Đăng nhập để xem bài tập và hỏi trợ lý dinh dưỡng.'
                    : 'Tạo tài khoản để bắt đầu hành trình sống khỏe.'}
                </p>
                {mode === 'signup' && (
                  <label className={styles.label}>
                    <span className={styles.labelText}>Họ và tên</span>
                    <input
                      type="text"
                      required
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className={styles.input}
                    />
                  </label>
                )}
                <label className={styles.label}>
                  <span className={styles.labelText}>Email</span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={styles.input}
                    autoComplete="email"
                  />
                </label>
                {mode === 'signup' && (
                  <>
                    <label className={styles.label}>
                      <span className={styles.labelText}>Số điện thoại</span>
                      <input
                        type="tel"
                        required
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className={styles.input}
                      />
                    </label>
                    <label className={styles.label}>
                      <span className={styles.labelText}>Ngày tháng năm sinh</span>
                      <input
                        type="date"
                        required
                        autoComplete="bday"
                        value={dateOfBirth}
                        onChange={(e) => setDateOfBirth(e.target.value)}
                        className={styles.input}
                      />
                    </label>
                  </>
                )}
                <label className={styles.label}>
                  <span className={styles.labelText}>Mật khẩu</span>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={styles.input}
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  />
                </label>
                {mode === 'signup' && (
                  <label className={styles.label}>
                    <span className={styles.labelText}>Xác nhận lại mật khẩu</span>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className={styles.input}
                      autoComplete="new-password"
                    />
                  </label>
                )}
                {mode === 'signin' && (
                  <p className={styles.forgotPassword}>
                    <a href="/forgot-password" className={styles.linkButton}>Quên mật khẩu?</a>
                  </p>
                )}
                {message && <p role="alert" className={styles.message}>{message}</p>}
                <button type="submit" disabled={busy} className={styles.primaryButton}>
                  {busy ? 'Đang xử lý…' : mode === 'signin' ? 'Đăng nhập' : 'Đăng ký tài khoản'}
                </button>
                <div className={styles.divider} aria-hidden="true"><span>hoặc tiếp tục với</span></div>
                <button type="button" onClick={signInWithGoogle} disabled={busy} className={styles.googleButton}>
                  <svg aria-hidden="true" viewBox="0 0 48 48" className={styles.googleIcon}>
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.25 5.48-4.72 7.18l7.62 5.91c4.45-4.11 7.14-10.17 7.14-17.56Z" />
                    <path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a23.9 23.9 0 0 0 0 21.56l7.98-6.19Z" />
                    <path fill="#34A853" d="M24 48c6.47 0 11.9-2.13 15.86-5.8l-7.62-5.91c-2.12 1.42-4.84 2.26-8.24 2.26-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
                  </svg>
                  {busy ? 'Đang chuyển đến Google…' : 'Tiếp tục với Google'}
                </button>
                <p className={styles.footer}>
                  {mode === 'signin' ? 'Chưa có tài khoản?' : 'Đã có tài khoản?'}
                  {' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode(mode === 'signin' ? 'signup' : 'signin');
                      setMessage(null);
                    }}
                    className={styles.linkButton}
                  >
                    {mode === 'signin' ? 'Đăng ký ngay' : 'Đăng nhập'}
                  </button>
                </p>
              </>
            )}
          </form>
        </section>
      </div>
    </main>
  );
}
