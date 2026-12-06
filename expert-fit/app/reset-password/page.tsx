'use client';

import { useEffect, useRef, useState } from 'react';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';
import styles from '../login/login.module.css';

export default function ResetPasswordPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      videoRef.current?.pause();
    }

    let active = true;
    void getSupabaseBrowserClient().auth.getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setMessage(error.message);
          return;
        }
        setHasSession(Boolean(data.session));
      })
      .catch((err: unknown) => {
        if (active) setMessage(err instanceof Error ? err.message : 'Không kiểm tra được phiên đặt lại mật khẩu.');
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !hasSession) return;
    if (password !== confirmPassword) {
      setMessage('Mật khẩu xác nhận không khớp.');
      return;
    }

    setBusy(true);
    setMessage(null);
    try {
      const { error } = await getSupabaseBrowserClient().auth.updateUser({ password });
      if (error) throw error;
      setComplete(true);
      setMessage('Mật khẩu đã được cập nhật. Bạn có thể đăng nhập bằng mật khẩu mới.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Không cập nhật được mật khẩu.');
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
            <h2 className={styles.visualTitle}>Đặt mật khẩu mới</h2>
            <p className={styles.visualText}>Chọn mật khẩu mới để tiếp tục sử dụng tài khoản.</p>
          </div>
        </section>

        <section className={styles.panel}>
          <div className={styles.panelInner}>
            <a className={styles.brand} href="/">Sống Khoẻ</a>
            <h1 className={styles.heading}>Đặt mật khẩu mới</h1>
            {checkingSession ? (
              <p className={styles.sub}>Đang kiểm tra liên kết đặt lại…</p>
            ) : complete ? (
              <>
                <p role="status" className={styles.message}>{message}</p>
                <a href="/login" className={styles.primaryButton}>Quay lại đăng nhập</a>
              </>
            ) : hasSession ? (
              <form onSubmit={submit}>
                <p className={styles.sub}>Mật khẩu cần có ít nhất 8 ký tự.</p>
                <label className={styles.label}>
                  <span className={styles.labelText}>Mật khẩu mới</span>
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={styles.input}
                  />
                </label>
                <label className={styles.label}>
                  <span className={styles.labelText}>Xác nhận mật khẩu mới</span>
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={styles.input}
                  />
                </label>
                {message && <p role="alert" className={styles.message}>{message}</p>}
                <button type="submit" disabled={busy} className={styles.primaryButton}>
                  {busy ? 'Đang cập nhật…' : 'Lưu mật khẩu mới'}
                </button>
              </form>
            ) : (
              <>
                <p role="alert" className={styles.message}>
                  {message ?? 'Liên kết đặt lại không hợp lệ hoặc đã hết hạn. Hãy yêu cầu liên kết mới.'}
                </p>
                <a href="/forgot-password" className={styles.textButton}>Yêu cầu liên kết mới</a>
              </>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
