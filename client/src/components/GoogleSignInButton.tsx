import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { api } from '../utils/api';

declare global {
  interface Window {
    google?: any;
  }
}

interface GoogleSignInButtonProps {
  mode?: 'signin' | 'signup';
  onSuccess: (user: any, isNewUser?: boolean) => void;
  showToast: (msg: string, type?: 'success' | 'danger' | 'warning' | 'info') => void;
}

export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  mode = 'signin',
  onSuccess,
  showToast
}) => {
  const buttonContainerRef = useRef<HTMLDivElement>(null);
  const [clientId, setClientId] = useState<string | null>(null);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let mounted = true;
    api.getGoogleConfig()
      .then((cfg) => {
        if (!mounted) return;
        setClientId(cfg.enabled ? cfg.clientId : null);
        setConfigLoaded(true);
      })
      .catch(() => {
        if (mounted) setConfigLoaded(true);
      });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!clientId || !buttonContainerRef.current) return;

    const initGoogle = () => {
      if (!window.google?.accounts?.id || !buttonContainerRef.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response: { credential?: string }) => {
          if (!response?.credential) {
            showToast('Google Sign-In did not return a credential.', 'danger');
            return;
          }
          setLoading(true);
          try {
            const res = await api.googleAuth(response.credential);
            onSuccess(res.user, res.isNewUser);
          } catch (err: any) {
            showToast(err?.message || 'Google Sign-In failed.', 'danger');
          } finally {
            setLoading(false);
          }
        }
      });

      buttonContainerRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(buttonContainerRef.current, {
        theme: 'outline',
        size: 'large',
        width: '100%',
        text: mode === 'signup' ? 'signup_with' : 'signin_with',
        shape: 'rectangular',
        logo_alignment: 'center'
      });
    };

    if (window.google?.accounts?.id) {
      initGoogle();
      return;
    }

    const existingScript = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existingScript) {
      existingScript.addEventListener('load', initGoogle);
      return () => existingScript.removeEventListener('load', initGoogle);
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initGoogle;
    document.body.appendChild(script);
  }, [clientId, mode, onSuccess, showToast]);

  if (!configLoaded) {
    return null;
  }

  return (
    <div className="mb-4">
      <div className="d-flex align-center gap-2 mb-3" style={{ opacity: 0.7 }}>
        <div style={{ flex: 1, height: '1px', background: 'var(--border-color)' }} />
        <span className="text-xs text-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          or
        </span>
        <div style={{ flex: 1, height: '1px', background: 'var(--border-color)' }} />
      </div>

      {loading ? (
        <div className="d-flex align-center justify-center gap-2 py-2 text-sm text-secondary">
          <Loader2 size={16} className="animate-spin" />
          <span>Signing in with Google...</span>
        </div>
      ) : clientId ? (
        <div
          ref={buttonContainerRef}
          style={{ display: 'flex', justifyContent: 'center', minHeight: '42px' }}
        />
      ) : (
        <button
          type="button"
          className="btn btn-outline w-100 d-flex align-center justify-center gap-2 py-2"
          style={{ fontSize: '0.88rem' }}
          onClick={() =>
            showToast('Google OAuth is not configured yet. Add GOOGLE_CLIENT_ID to .env on the server.', 'info')
          }
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
            <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
          </svg>
          <span>{mode === 'signup' ? 'Sign up with Google' : 'Sign in with Google'}</span>
        </button>
      )}
    </div>
  );
};
