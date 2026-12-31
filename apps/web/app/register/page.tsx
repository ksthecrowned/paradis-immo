'use client';

import { AuthShell } from '@/components/auth-shell';
import { registerWeb } from '@/lib/auth';
import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';

const inputClass =
  'block w-full rounded-lg border border-input-border bg-card px-3.5 py-3 text-sm text-active placeholder:text-placeholder focus:border-input-focus-border focus:ring-input-focus-border';

const btnPrimaryClass =
  'inline-flex w-full items-center justify-center rounded-lg bg-action px-4 py-3.5 text-sm font-semibold text-on-action hover:bg-action-hover disabled:opacity-50';

export default function RegisterPage(): React.JSX.Element {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Adresse d'une invitation, déjà connue.
  useEffect(() => {
    const invited = new URLSearchParams(window.location.search).get('email');
    if (invited) void Promise.resolve().then(() => setEmail(invited));
  }, []);

  async function onSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await registerWeb(email);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Créez votre compte de gestion"
      description="Indiquez votre adresse : nous vous envoyons un lien pour la vérifier et choisir votre mot de passe."
    >
        {sent ? (
          <div className="mt-4 space-y-3 text-sm text-muted">
            <p>
              Si l&apos;adresse est valide, un lien a été envoyé à{' '}
              <strong className="text-foreground">{email}</strong>.
            </p>
            <Link href="/login" className="font-semibold text-accent-ink hover:underline">
              Retour à la connexion
            </Link>
          </div>
        ) : (
          <form onSubmit={(e) => void onSubmit(e)} className="mt-4 space-y-4">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-active">Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
                placeholder="vous@exemple.com"
              />
            </label>
            {error ? (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            ) : null}
            <button type="submit" disabled={busy} className={btnPrimaryClass}>
              {busy ? 'Envoi…' : 'Recevoir le lien'}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-muted">
          Déjà un compte ?{' '}
          <Link href="/login" className="font-semibold text-accent-ink hover:underline">
            Se connecter
          </Link>
        </p>
    </AuthShell>
  );
}
