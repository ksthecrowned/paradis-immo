'use client';

import { AuthShell } from '@/components/auth-shell';
import { DashIcon } from '@/components/dash-icon';
import { useTheme } from '@/components/theme-provider';
import { loginWithPassword } from '@/lib/auth';
import { DASH_ICONS } from '@/lib/dash-icons';
import { signIn, signOut, useSession } from 'next-auth/react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useState } from 'react';

const inputClass =
  'block w-full rounded-lg border border-input-border bg-card px-3.5 py-3 text-sm text-active placeholder:text-placeholder transition-colors focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent-ink/25';

const btnPrimaryClass =
  'inline-flex w-full items-center justify-center rounded-lg bg-action px-4 py-3.5 text-sm font-semibold text-on-action transition-colors hover:bg-action-hover disabled:opacity-50';

const btnSecondaryClass =
  'inline-flex w-full items-center justify-center gap-3 rounded-lg border border-border bg-card px-4 py-3.5 text-sm font-semibold text-active transition-colors hover:bg-card-hover disabled:opacity-50';

const googleEnabled = process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === 'true';

function LoginForm(): React.JSX.Element {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, status } = useSession();
  const { theme, toggleTheme } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status !== 'authenticated' || !session?.user) return;
    // Dead refresh token (e.g. after re-seed): clear cookie or we loop
    // login ↔ onboarding forever.
    if (session.error === 'RefreshAccessTokenError') {
      void signOut({ redirect: false });
      return;
    }
    router.replace('/auth/continue');
  }, [status, session, router]);

  useEffect(() => {
    const code = searchParams.get('error');
    const sessionExpired = searchParams.get('session') === 'expired';
    void Promise.resolve().then(() => {
      if (sessionExpired) {
        setError('Session expirée. Reconnectez-vous.');
      }
      if (!code) return;
      if (code === 'Configuration') {
        setError(
          'Connexion Google indisponible (configuration ou réseau). Utilisez email / mot de passe, ou redémarrez le serveur web.',
        );
        return;
      }
      setError('Connexion refusée. Réessayez ou créez un compte.');
    });
  }, [searchParams]);

  async function onSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await loginWithPassword(email, password);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const { getSession } = await import('next-auth/react');
      const next = await getSession();
      router.refresh();
      router.replace('/auth/continue');
    } catch {
      setError('Connexion impossible');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Connectez-vous à votre espace"
      description="Retrouvez vos biens, vos mandats, vos baux et vos paiements."
      topRight={
        <button
          type="button"
          onClick={toggleTheme}
          className="inline-flex size-10 items-center justify-center rounded-lg text-muted transition-colors hover:bg-card-hover hover:text-active"
          aria-label={
            theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'
          }
        >
          <DashIcon
            icon={theme === 'dark' ? DASH_ICONS.sun : DASH_ICONS.moon}
            width={20}
            height={20}
          />
        </button>
      }
    >
            {googleEnabled ? (
              <>
                <button
                  type="button"
                  disabled={busy}
                  className={btnSecondaryClass}
                  onClick={() =>
                    void signIn('google', { callbackUrl: '/auth/continue' })
                  }
                >
                  <Image
                    src="/google-icon-logo-svgrepo-com.svg"
                    alt=""
                    width={22}
                    height={22}
                    className="size-5.5 shrink-0"
                    aria-hidden
                  />
                  Continuer avec Google
                </button>

                <div className="my-6 flex items-center gap-3">
                  <div className="h-px flex-1 bg-border" />
                  <span className="text-xs font-medium uppercase tracking-wide text-muted">
                    ou
                  </span>
                  <div className="h-px flex-1 bg-border" />
                </div>
              </>
            ) : null}

            <form
              onSubmit={(e) => void onSubmit(e)}
              className="space-y-4"
            >
              <div className="space-y-2.5">
                <label
                  htmlFor="login-email"
                  className="block text-sm font-medium text-active"
                >
                  Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputClass}
                  placeholder="vous@exemple.com"
                />
              </div>
              <div className="space-y-2.5">
                <label
                  htmlFor="login-password"
                  className="block text-sm font-medium text-active"
                >
                  Mot de passe
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${inputClass} pe-11`}
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute inset-e-2 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:text-active"
                    aria-label={
                      showPassword
                        ? 'Masquer le mot de passe'
                        : 'Afficher le mot de passe'
                    }
                  >
                    <DashIcon
                      icon={
                        showPassword ? DASH_ICONS.eyeOff : DASH_ICONS.eye
                      }
                      width={18}
                      height={18}
                    />
                  </button>
                </div>
              </div>

              {error ? (
                <p
                  role="alert"
                  className="rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
                >
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={busy}
                className={btnPrimaryClass}
              >
                {busy ? 'Connexion…' : 'Se connecter'}
              </button>
            </form>

          <p className="mt-6 text-center text-sm text-muted">
            Pas encore de compte ?{' '}
            <Link
              href="/register"
              className="font-semibold text-accent-ink hover:underline"
            >
              Créer un compte
            </Link>
          </p>
    </AuthShell>
  );
}

export default function LoginPage(): React.JSX.Element {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-muted">
          Chargement…
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
