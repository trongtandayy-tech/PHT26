'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import styles from '../login/login.module.css';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';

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

export default function ForgotPasswordPage() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [email, setEmail] = useState('');
  const [verificationEmail, setVerificationEmail] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      videoRef.current?.pause();
    }

    if (new URLSearchParams(window.location.search).get('error') === 'reset') {
      setMessage('Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. Hãy yêu cầu liên kết mới.');
    }
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage(null);

    try {
      const response = await fetch('/api/auth/send-recovery-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(apiErrorMessage(result, 'Không gửi được mã khôi phục.'));
      setVerificationEmail(email.trim().toLowerCase());
      setOtp('');
      setMessage(result?.message ?? 'Nếu email này có tài khoản, mã khôi phục sẽ được gửi. Hãy kiểm tra cả Thư rác.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Không gửi được yêu cầu đặt lại mật khẩu.');
    } finally {
      setBusy(false);
    }
  }

  async function verifyRecoveryOtp(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !verificationEmail) return;
    setBusy(true);
    setMessage(null);
    try {
      const { data, error } = await getSupabaseBrowserClient().auth.verifyOtp({
        email: verificationEmail,
        token: otp,
        type: 'recovery',
      });
      if (error) throw error;
      if (!data.session) throw new Error('Không tạo được phiên khôi phục. Hãy yêu cầu mã mới.');
      router.push('/reset-password');
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Không xác minh được mã khôi phục.');
    } finally {
      setBusy(false);
    }
  }

  async function resendRecoveryEmail() {
    if (busy || !verificationEmail) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch('/api/auth/send-recovery-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: verificationEmail }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(apiErrorMessage(result, 'Không gửi lại được mã khôi phục.'));
      setMessage(result?.message ?? 'Nếu email này có tài khoản, mã khôi phục sẽ được gửi. Hãy kiểm tra cả Thư rác.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Không gửi lại được hướng dẫn khôi phục.');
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
            <h2 className={styles.visualTitle}>Khôi phục quyền truy cập</h2>
            <p className={styles.visualText}>Chúng tôi sẽ gửi mã xác minh đặt lại mật khẩu đến email của bạn.</p>
          </div>
        </section>

        <section className={styles.panel}>
          <form onSubmit={verificationEmail ? verifyRecoveryOtp : submit} className={styles.panelInner}>
            <a className={styles.brand} href="/">Sống Khoẻ</a>
            <h1 className={styles.heading}>{verificationEmail ? 'Xác minh khôi phục' : 'Quên mật khẩu?'}</h1>
            <p className={styles.sub}>
              {verificationEmail
                ? `Nhập mã 6 số đã gửi đến ${verificationEmail}.`
                : 'Nhập email đã đăng ký để nhận mã 6 số đặt lại mật khẩu.'}
            </p>
            {verificationEmail ? (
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
                  aria-label="Mã khôi phục"
                />
              </label>
            ) : (
              <label className={styles.label}>
                <span className={styles.labelText}>Email đăng ký</span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={styles.input}
                />
              </label>
            )}
            {message && <p role="status" className={styles.message}>{message}</p>}
            <button type="submit" disabled={busy} className={styles.primaryButton}>
              {busy
                ? 'Đang xử lý…'
                : verificationEmail
                  ? 'Xác minh mã'
                  : 'Gửi mã khôi phục'}
            </button>
            {verificationEmail && (
              <>
                <button type="button" onClick={resendRecoveryEmail} disabled={busy} className={styles.textButton}>
                  Gửi lại hướng dẫn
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
                  Đổi email
                </button>
              </>
            )}
            <p className={styles.footer}><a href="/login" className={styles.linkButton}>Quay lại đăng nhập</a></p>
          </form>
        </section>
      </div>
    </main>
  );
}
