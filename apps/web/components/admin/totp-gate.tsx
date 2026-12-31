'use client';

import { PageState } from '@/components/dashboard';
import { FormField, Input } from '@/components/forms';
import { Button } from '@/components/primitives';
import {
  checkTotp,
  confirmTotpSetup,
  isTotpEnabled,
  setFinanceCode,
  startTotpSetup,
} from '@/lib/admin/finance';
import { ApiError } from '@/lib/api';
import { useCallback, useEffect, useState } from 'react';

const CARD = 'max-w-lg space-y-4 rounded-2xl border border-border bg-card p-6';

/** Demande le code à 6 chiffres, ou aide à activer l'application qui le donne. */
export function TotpGate({
  expired,
  onUnlock,
}: {
  /** Un code a déjà servi et n'est plus valable. */
  expired: boolean;
  onUnlock: () => void;
}): React.JSX.Element {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setEnabled(await isTotpEnabled());
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de vérifier votre accès.',
      );
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  async function run(action: () => Promise<void>): Promise<void> {
    setBusy(true);
    setProblem(null);
    try {
      await action();
    } catch (err) {
      setValue('');
      setProblem(
        err instanceof ApiError &&
          (err.body as { code?: string } | null)?.code === 'TOTP_CODE_INVALID'
          ? 'Ce code est faux ou expiré. Prenez le suivant.'
          : err instanceof ApiError
            ? err.message
            : 'La vérification a échoué. Réessayez.',
      );
    } finally {
      setBusy(false);
    }
  }

  const submit = (): Promise<void> =>
    run(async () => {
      await (enabled ? checkTotp(value) : confirmTotpSetup(value));
      setFinanceCode(value);
      onUnlock();
    });

  if (error || enabled === null) {
    return <PageState error={error} onRetry={() => void load()} />;
  }

  if (!enabled && !secret) {
    return (
      <div className={CARD}>
        <h2 className="text-xl font-bold text-active">
          Protégez d’abord votre accès
        </h2>
        <p className="text-muted">
          Les pages d’argent demandent un code qui change toutes les 30
          secondes. Il vient d’une application sur votre téléphone, comme Google
          Authenticator.
        </p>
        {problem ? (
          <p role="alert" className="text-sm text-danger">
            {problem}
          </p>
        ) : null}
        <Button
          loading={busy}
          onClick={() =>
            void run(async () => setSecret((await startTotpSetup()).secret))
          }
        >
          Activer les codes
        </Button>
      </div>
    );
  }

  return (
    <form
      className={CARD}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <h2 className="text-xl font-bold text-active">
        {enabled ? 'Entrez votre code' : 'Reliez votre application'}
      </h2>
      {secret ? (
        <div className="space-y-2 text-muted">
          <p>
            Dans l’application, ajoutez un compte avec cette clé, puis saisissez
            le code affiché.
          </p>
          <p className="select-all break-all rounded-lg bg-search px-3 py-2.5 font-semibold tracking-wider text-active">
            {secret.replace(/(.{4})/g, '$1 ').trim()}
          </p>
        </div>
      ) : (
        <p className="text-muted">
          {expired
            ? 'Le code précédent a expiré. Prenez celui affiché maintenant dans votre application.'
            : 'Ouvrez votre application d’authentification et recopiez le code de Paradis Immo.'}
        </p>
      )}
      <FormField name="totp" label="Code à 6 chiffres" error={problem}>
        <Input
          id="totp"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          maxLength={6}
          value={value}
          className="max-w-48 text-center text-2xl font-bold tracking-[0.3em]"
          onChange={(event) =>
            setValue(event.target.value.replace(/\D/g, '').slice(0, 6))
          }
        />
      </FormField>
      <Button type="submit" loading={busy} disabled={value.length !== 6}>
        {enabled ? 'Continuer' : 'Activer et continuer'}
      </Button>
    </form>
  );
}
