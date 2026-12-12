import React, { useState, useEffect } from 'react';
import { HeartPulse, Lock, Mail, Loader2, ShieldCheck, ArrowLeft } from 'lucide-react';
import { api } from '../utils/api';
import type { User } from '../utils/api';
import { GoogleSignInButton } from './GoogleSignInButton';

interface LoginProps {
  onLoginSuccess: (user: User) => void;
  showToast: (msg: string, type?: 'success' | 'danger' | 'warning' | 'info') => void;
  clearToasts?: () => void;
}

export const Login: React.FC<LoginProps> = ({ onLoginSuccess, showToast, clearToasts }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'credentials' | 'otp'>('credentials');
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      showToast('Please fill out all fields.', 'warning');
      return;
    }

    setLoading(true);
    try {
      const res = await api.requestLoginOtp(email, password);
      setDevOtpHint(res.devOtp || null);
      setOtp('');
      setStep('otp');
      setResendCooldown(res.resendCooldownSeconds ?? 60);
      showToast(res.message, 'info');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Login failed. Please check credentials.';
      const match = message.match(/wait (\d+)s/i);
      if (match) {
        setStep('otp');
        setResendCooldown(parseInt(match[1], 10));
      }
      showToast(message, 'danger');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanedOtp)) {
      showToast('Please enter the 6-digit verification code.', 'warning');
      return;
    }

    setLoading(true);
    try {
      const user = await api.verifyLoginOtp(email, cleanedOtp);
      if (clearToasts) clearToasts();
      showToast(`Welcome back, ${user.email}!`, 'success');
      onLoginSuccess(user);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Invalid verification code.', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || loading) return;
    setLoading(true);
    try {
      const res = await api.requestLoginOtp(email, password);
      setDevOtpHint(res.devOtp || null);
      setResendCooldown(res.resendCooldownSeconds ?? 60);
      showToast('A new verification code has been sent.', 'info');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not resend code.';
      const match = message.match(/wait (\d+)s/i);
      if (match) {
        setResendCooldown(parseInt(match[1], 10));
      }
      showToast(message, 'danger');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card panel panel-glass">
        <div className="logo-area justify-center mb-3">
          <div className="logo-icon">
            <HeartPulse size={24} />
          </div>
          <span className="logo-text">Vital<span>Diary</span></span>
        </div>
        
        <div className="auth-header text-center mb-4">
          <h2>{step === 'otp' ? 'Verify Your Email' : 'Secure Login'}</h2>
          <p className="text-secondary text-sm">
            {step === 'otp'
              ? `Enter the 6-digit code sent to ${email}`
              : 'Access your digital health logs securely from any device.'}
          </p>
        </div>

        {step === 'credentials' ? (
          <>
            <form onSubmit={handleRequestOtp} className="auth-form">
              <div className="form-group mb-4">
                <label htmlFor="login-email">Email Address</label>
                <div className="input-unit-wrapper">
                  <input
                    id="login-email"
                    type="email"
                    className="form-control"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    style={{ paddingLeft: '2.75rem' }}
                  />
                  <span style={{ position: 'absolute', left: '1rem', color: 'var(--text-muted)' }}>
                    <Mail size={18} />
                  </span>
                </div>
              </div>

              <div className="form-group mb-4">
                <label htmlFor="login-password">Password</label>
                <div className="input-unit-wrapper">
                  <input
                    id="login-password"
                    type="password"
                    className="form-control"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    style={{ paddingLeft: '2.75rem' }}
                  />
                  <span style={{ position: 'absolute', left: '1rem', color: 'var(--text-muted)' }}>
                    <Lock size={18} />
                  </span>
                </div>
              </div>

              <button type="submit" className="btn btn-primary w-100 py-3 mb-4" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>Sending OTP...</span>
                  </>
                ) : (
                  <span>Sign In with OTP</span>
                )}
              </button>
            </form>

            <GoogleSignInButton
              mode="signin"
              showToast={showToast}
              onSuccess={(user) => {
                if (clearToasts) clearToasts();
                showToast(`Welcome, ${user.email}!`, 'success');
                onLoginSuccess(user);
              }}
            />
          </>
        ) : (
          <form onSubmit={handleVerifyOtp} className="auth-form">
            {devOtpHint && (
              <div
                className="mb-3 text-xs text-center"
                style={{
                  padding: '0.6rem 0.75rem',
                  borderRadius: '8px',
                  background: 'rgba(110, 60, 240, 0.12)',
                  border: '1px solid var(--border-color-active)',
                  color: 'var(--text-primary)'
                }}
              >
                SMTP not configured (dev mode). Your verification code is: <strong>{devOtpHint}</strong>
              </div>
            )}

            <div className="form-group mb-4">
              <label htmlFor="login-otp">6-Digit Verification Code</label>
              <div className="input-unit-wrapper">
                <input
                  id="login-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  className="form-control"
                  placeholder="123456"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                  autoFocus
                  style={{ paddingLeft: '2.75rem', letterSpacing: '0.35em', fontWeight: 700, fontSize: '1.1rem' }}
                />
                <span style={{ position: 'absolute', left: '1rem', color: 'var(--text-muted)' }}>
                  <ShieldCheck size={18} />
                </span>
              </div>
            </div>

            <button type="submit" className="btn btn-primary w-100 py-3 mb-3" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <span>Verify & Sign In</span>
              )}
            </button>

            <div className="d-flex justify-between align-center mb-4 text-xs">
              <button
                type="button"
                className="btn-text p-0 d-flex align-center gap-1"
                onClick={() => {
                  setStep('credentials');
                  setOtp('');
                  setDevOtpHint(null);
                }}
              >
                <ArrowLeft size={14} />
                <span>Back</span>
              </button>
              <button
                type="button"
                className="btn-text p-0"
                disabled={resendCooldown > 0 || loading}
                onClick={handleResendOtp}
              >
                {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}
              </button>
            </div>
          </form>
        )}

        <div className="auth-footer text-center">
          <p className="text-secondary text-sm mb-3">
            <a href="/" className="btn-text btn-sm d-inline-flex align-center gap-1">
              <ArrowLeft size={14} />
              Back to VitalDiary
            </a>
          </p>
          <p className="text-secondary text-sm">
            Don't have an account?{' '}
            <a href="/register" className="btn-text btn-sm">Create Account</a>
          </p>

          <div className="auth-business-info mt-4 pt-3 border-top text-xs text-muted" style={{ lineHeight: '1.6' }}>
            <div className="d-flex justify-center align-center gap-2 flex-wrap" style={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
              <a href="/pricing" className="btn-text btn-sm" style={{ color: 'var(--text-muted)' }}>Pricing</a>
              <span>•</span>
              <a href="/terms" className="btn-text btn-sm" style={{ color: 'var(--text-muted)' }}>Terms of Service</a>
              <span>•</span>
              <a href="/privacy" className="btn-text btn-sm" style={{ color: 'var(--text-muted)' }}>Privacy Policy</a>
              <span>•</span>
              <a href="/refund" className="btn-text btn-sm" style={{ color: 'var(--text-muted)' }}>Refund Policy</a>
              <span>•</span>
              <a href="/contact" className="btn-text btn-sm" style={{ color: 'var(--text-muted)' }}>Contact Us</a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
