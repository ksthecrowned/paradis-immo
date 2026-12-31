'use client';

import { appDialog } from '@/components/dialogs/app-dialog';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { DashboardPageHeader, StatusBadge } from '@/components/dashboard';
import { ApiError } from '@/lib/api';
import {
  getPayment,
  getPaymentReceipt,
  paymentStatusLabel,
  paymentStatusTone,
  validatePayment,
  validationQuestion,
  type PublicPayment,
} from '@/lib/owner/payments';
import { ROUTES } from '@/lib/routes';
import { useRequireSession } from '@/hooks/use-require-session';
import { PaymentTimeline } from '@/components/payments/payment-timeline';

export interface PaymentDetailProps {
  paymentId: string;
  role?: 'owner' | 'agent';
}

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

function formatMoney(amount: string, currency: string): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(Number(amount));
}

export function PaymentDetail({
  paymentId,
  role = 'owner',
}: PaymentDetailProps): React.JSX.Element {
  const { ready } = useRequireSession();
  const [payment, setPayment] = useState<PublicPayment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const listHref =
    role === 'agent'
      ? ROUTES.agent.paymentsValidation
      : ROUTES.owner.payments;
  const dashboardHref =
    role === 'agent' ? ROUTES.agent.dashboard : ROUTES.owner.dashboard;
  const listLabel =
    role === 'agent' ? 'Validation des paiements' : 'Paiements';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getPayment(paymentId);
      setPayment(data);
      setError(null);
    } catch (err) {
      setPayment(null);
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger le paiement.',
      );
    } finally {
      setLoading(false);
    }
  }, [paymentId]);

  useEffect(() => {
    if (!ready) return;
    void Promise.resolve().then(() => load());
  }, [load, ready]);

  const handleValidate = useCallback(async () => {
    if (!payment) return;
    if (
      !await appDialog.confirm({
          message: validationQuestion(
            payment,
            formatMoney(payment.amount, payment.currency),
          ),
        })
    ) {
      return;
    }
    setBusy(true);
    try {
      await validatePayment(payment.id);
      await load();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de valider le paiement.',
      );
    } finally {
      setBusy(false);
    }
  }, [load, payment]);

  const handleReceipt = useCallback(async () => {
    setBusy(true);
    try {
      const receipt = await getPaymentReceipt(paymentId);
      window.open(receipt.url, '_blank', 'noopener,noreferrer');
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible d’ouvrir le reçu.',
      );
    } finally {
      setBusy(false);
    }
  }, [paymentId]);

  if (!ready || loading) {
    return (
      <section className="space-y-4">
        <p className="text-sm text-muted">Chargement…</p>
      </section>
    );
  }

  if (!payment) {
    return (
      <section className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger"
          >
            {error}
          </div>
        ) : null}
        <Link href={listHref} className="text-sm text-accent-ink">
          ← Retour aux paiements
        </Link>
      </section>
    );
  }

  const canValidate =
    (payment.method === 'CASH' || payment.isDepositRefund === true) &&
    payment.status === 'PENDING_VALIDATION';

  return (
    <section className="space-y-6">
      <DashboardPageHeader
        title={payment.reference}
        breadcrumb={[
          { label: 'Paradis Immo', href: dashboardHref },
          { label: listLabel, href: listHref },
          { label: payment.reference },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              label={paymentStatusLabel(payment.status)}
              tone={paymentStatusTone(payment.status)}
            />
            {canValidate ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleValidate()}
                className="rounded-lg bg-action px-4 py-2 text-sm font-medium text-on-action hover:bg-action-hover disabled:opacity-50"
              >
                {busy
                  ? 'Validation…'
                  : payment.isDepositRefund
                    ? 'Confirmer que l’argent est rendu'
                    : 'Valider le paiement'}
              </button>
            ) : null}
            {payment.status === 'VALIDATED' && !payment.isDepositRefund ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleReceipt()}
                className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-active hover:bg-card-hover disabled:opacity-50"
              >
                Ouvrir le reçu
              </button>
            ) : null}
            <Link
              href={listHref}
              className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-active hover:bg-card-hover"
            >
              Liste
            </Link>
          </div>
        }
      />

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          {error}
        </div>
      ) : null}

      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted">Montant</dt>
          <dd>{formatMoney(payment.amount, payment.currency)}</dd>
        </div>
        <div>
          <dt className="text-muted">Méthode</dt>
          <dd>{payment.method === 'CASH' ? 'Espèces' : 'Mobile money'}</dd>
        </div>
        <div>
          <dt className="text-muted">Payeur</dt>
          <dd className="font-mono text-xs">{payment.userId}</dd>
        </div>
        <div>
          <dt className="text-muted">Créé le</dt>
          <dd>{formatDate(payment.createdAt)}</dd>
        </div>
        {payment.validatedAt ? (
          <div>
            <dt className="text-muted">Validé le</dt>
            <dd>{formatDate(payment.validatedAt)}</dd>
          </div>
        ) : null}
        {payment.validatedBy ? (
          <div>
            <dt className="text-muted">Validé par</dt>
            <dd className="font-mono text-xs">{payment.validatedBy}</dd>
          </div>
        ) : null}
      </dl>

      {(payment.allocations?.length ?? 0) > 0 ? (
        <div className="space-y-2">
          <h2 className="text-sm font-medium">Allocations</h2>
          <ul className="space-y-1 text-sm">
            {payment.allocations!.map((a) => (
              <li key={a.id} className="font-mono text-xs">
                {a.type} · {a.amount} · {a.rentScheduleId ?? a.refId}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <PaymentTimeline paymentId={payment.id} />
    </section>
  );
}
