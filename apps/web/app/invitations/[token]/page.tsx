'use client';

import { appDialog } from '@/components/dialogs/app-dialog';
import { BrandMark } from '@/components/dashboard/brand-mark';
import { Button } from '@/components/primitives';
import { ApiError, apiFetch, invalidateAccessTokenCache } from '@/lib/api';
import { rememberInvitation } from '@/lib/return-path';
import { memberRoleLabel } from '@/lib/team';
import { signOut, useSession } from 'next-auth/react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';

interface Preview {
  organization: { id: string; name: string; cityLabel: string | null };
  role: string;
  email: string | null;
  hasAccount: boolean;
  expiresAt: string;
}

const LINK =
  'inline-flex h-12 items-center justify-center rounded-lg px-5 font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink';

const RIGHTS: Record<string, string> = {
  OWNER: 'Vous suivrez vos biens, vos loyers et vos reversements.',
  ADMIN:
    'Vous verrez tous les biens et les finances, et vous gérerez l’équipe.',
  AGENT: 'Vous verrez les biens et les mandats qui vous sont confiés.',
};

function message(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

/**
 * Page d'invitation (spec 02) : on montre d'abord qui invite et pour quel
 * rôle. L'invitation survit à la connexion ou à la création du compte.
 */
export default function InvitationPage(): React.JSX.Element {
  const token = String(useParams<{ token: string }>()?.token ?? '');
  const { data: session, status, update } = useSession();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
  const [declined, setDeclined] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;
    void apiFetch<Preview>(`/invitations/${encodeURIComponent(token)}`, {
      anonymous: true,
    })
      .then((row) => {
        if (!active) return;
        setPreview(row);
        rememberInvitation(token);
      })
      .catch((err: unknown) => {
        if (!active) return;
        // Lien mort : ne plus y ramener la personne après sa connexion.
        if (err instanceof ApiError) rememberInvitation(null);
        setError(message(err, 'Impossible d’ouvrir cette invitation.'));
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function accept(): Promise<void> {
    setBusy('accept');
    setProblem(null);
    try {
      await apiFetch(`/invitations/${encodeURIComponent(token)}/accept`, {
        method: 'POST',
        body: {},
      });
      rememberInvitation(null);
      // Le rôle vient de changer : la session doit le savoir avant d'entrer.
      invalidateAccessTokenCache();
      // Un objet est nécessaire : sans lui, la session n'est que relue.
      await update({ refresh: true });
      window.location.assign('/auth/continue');
    } catch (err) {
      setProblem(message(err, 'L’invitation n’a pas été acceptée.'));
      setBusy(null);
    }
  }

  async function decline(): Promise<void> {
    const ok = await appDialog.confirm({
      title: 'Refuser l’invitation ?',
      message: 'Le lien ne marchera plus. L’agence devra vous réinviter.',
      confirmLabel: 'Refuser',
      variant: 'danger',
    });
    if (!ok) return;
    setBusy('decline');
    setProblem(null);
    try {
      await apiFetch(`/invitations/${encodeURIComponent(token)}/decline`, {
        method: 'POST',
        body: {},
      });
      rememberInvitation(null);
      setDeclined(true);
    } catch (err) {
      setProblem(message(err, 'L’invitation n’a pas été refusée.'));
    } finally {
      setBusy(null);
    }
  }

  const signedInAs = session?.user?.email ?? null;
  const wrongAccount =
    status === 'authenticated' &&
    preview?.email != null &&
    signedInAs?.toLowerCase() !== preview.email.toLowerCase();
  const back = encodeURIComponent(`/invitations/${token}`);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 bg-background px-4 py-12">
      <BrandMark />
      <div className="w-full max-w-lg space-y-5 rounded-2xl border border-border bg-card p-6 sm:p-8">
        {error ? (
          <>
            <h1 className="font-display text-2xl font-bold text-active">
              Cette invitation ne marche pas
            </h1>
            <p role="alert" className="text-muted">
              {error} Demandez un nouveau lien à la personne qui vous a invité.
            </p>
          </>
        ) : declined ? (
          <>
            <h1 className="font-display text-2xl font-bold text-active">
              Invitation refusée
            </h1>
            <p className="text-muted">Vous pouvez fermer cette page.</p>
          </>
        ) : !preview || status === 'loading' ? (
          <p role="status" className="text-muted">
            Ouverture de l’invitation…
          </p>
        ) : (
          <>
            <div className="space-y-2">
              <h1 className="font-display text-2xl font-bold text-balance text-active">
                {preview.organization.name} vous invite
              </h1>
              <p className="text-muted">
                Rôle proposé :{' '}
                <span className="font-semibold text-active">
                  {memberRoleLabel(preview.role)}
                </span>
                . {RIGHTS[preview.role] ?? ''}
              </p>
            </div>

            {problem ? (
              <p role="alert" className="text-danger">
                {problem}
              </p>
            ) : null}

            {wrongAccount ? (
              <div className="space-y-4">
                <p className="text-active">
                  L’invitation est pour <strong>{preview.email}</strong>, et
                  vous êtes connecté avec{' '}
                  <strong>{signedInAs ?? 'un autre compte'}</strong>.
                </p>
                <Button
                  size="lg"
                  onClick={() =>
                    void signOut({ callbackUrl: `/login?callbackUrl=${back}` })
                  }
                >
                  Changer de compte
                </Button>
              </div>
            ) : status === 'authenticated' ? (
              <div className="flex flex-col gap-3 sm:flex-row">
                <Button
                  size="lg"
                  loading={busy === 'accept'}
                  disabled={busy !== null}
                  onClick={() => void accept()}
                >
                  Accepter l’invitation
                </Button>
                <Button
                  size="lg"
                  variant="ghost"
                  loading={busy === 'decline'}
                  disabled={busy !== null}
                  onClick={() => void decline()}
                >
                  Refuser
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Link
                    href={`/login?callbackUrl=${back}`}
                    className={`${LINK} ${preview.email && !preview.hasAccount ? 'border border-border text-active hover:bg-card-hover' : 'bg-action text-on-action hover:bg-action-hover'}`}
                  >
                    Se connecter
                  </Link>
                  {preview.hasAccount ? null : (
                    <Link
                      href={`/register${preview.email ? `?email=${encodeURIComponent(preview.email)}` : ''}`}
                      className={`${LINK} ${preview.email ? 'bg-action text-on-action hover:bg-action-hover' : 'border border-border text-active hover:bg-card-hover'}`}
                    >
                      Créer mon compte
                    </Link>
                  )}
                </div>
                {preview.email ? (
                  <p className="text-sm text-muted">
                    Utilisez l’adresse {preview.email}.
                  </p>
                ) : null}
              </div>
            )}

            <p className="text-sm text-muted">
              Valable jusqu’au{' '}
              {new Date(preview.expiresAt).toLocaleDateString('fr-FR', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
              .
            </p>
          </>
        )}
      </div>
    </main>
  );
}
