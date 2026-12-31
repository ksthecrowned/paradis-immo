'use client';

import { appDialog } from '@/components/dialogs/app-dialog';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DashboardPageHeader,
  ListDataTable,
  StatusBadge,
  type ListColumn,
} from '@/components/dashboard';
import { ApiError } from '@/lib/api';
import {
  listPendingValidationPayments,
  validatePayment,
  type PublicPayment,
} from '@/lib/agent/payments';
import { validationQuestion } from '@/lib/owner/payments';
import { RecordCashFromPaymentsPanel } from '@/components/payments/record-cash-from-payments-panel';
import { ROUTES } from '@/lib/routes';
import { useRequireSession } from '@/hooks/use-require-session';

function formatMoney(amount: string, currency: string): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(Number(amount));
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

export function AgentPaymentsValidationPage({
  embedded = false,
}: {
  /** Affiche l'écran sans son propre en-tête (usage comme onglet). */
  embedded?: boolean;
}): React.JSX.Element {
  const { ready } = useRequireSession();
  const [rows, setRows] = useState<PublicPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [validatingId, setValidatingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // Scoped server-side to operable portfolio (assigned / gérant / owner).
      const data = await listPendingValidationPayments();
      setRows(data);
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger la file de validation.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    void Promise.resolve().then(() => load());
  }, [load, ready]);

  const handleValidate = useCallback(
    async (payment: PublicPayment) => {
      if (!await appDialog.confirm({
          message: validationQuestion(
            payment,
            formatMoney(payment.amount, payment.currency),
          ),
        })) {
        return;
      }
      setValidatingId(payment.id);
      try {
        await validatePayment(payment.id);
        await load();
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : 'Impossible de valider le paiement.',
        );
      } finally {
        setValidatingId(null);
      }
    },
    [load],
  );

  const columns = useMemo<ListColumn<PublicPayment>[]>(
    () => [
      {
        key: 'createdAt',
        label: 'Date',
        sortable: true,
        render: (value) => formatDate(String(value)),
      },
      {
        key: 'reference',
        label: 'Référence',
        sortable: true,
        render: (_value, row) => (
          <span>
            {row.reference}
            {row.isDepositRefund ? (
              <span className="block text-sm font-semibold text-active">
                Dépôt de garantie à rendre au locataire
              </span>
            ) : null}
          </span>
        ),
      },
      {
        key: 'amount',
        label: 'Montant',
        sortable: true,
        render: (_value, row) => formatMoney(row.amount, row.currency),
        getFilterValue: (row) => `${row.amount} ${row.currency}`,
      },
      {
        key: 'method',
        label: 'Méthode',
        sortable: true,
        render: () => <StatusBadge label="Espèces" tone="neutral" />,
      },
      {
        key: 'status',
        label: 'Statut',
        sortable: true,
        render: () => <StatusBadge label="À valider" tone="warning" />,
      },
    ],
    [],
  );

  return (
    <section className="space-y-6">
      {embedded ? null : <DashboardPageHeader title="Validation des paiements" />}

      <RecordCashFromPaymentsPanel
        onRecorded={load}
        onError={setError}
      />

      {error ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      <ListDataTable
        data={rows}
        columns={columns}
        loading={loading}
        onRefresh={load}
        entityLabel="paiements"
        searchPlaceholder="Rechercher un paiement…"
        emptyMessage="Aucun paiement en attente sur votre portefeuille."
        tableId="agent-payments-validation-table"
        actions={(row) => (
          <div className="flex flex-wrap gap-2">
            <Link
              href={ROUTES.agent.payment(row.id)}
              className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-active hover:bg-card-hover"
            >
              Voir
            </Link>
            <button
              type="button"
              disabled={validatingId === row.id}
              onClick={() => void handleValidate(row)}
              className="rounded-lg bg-action px-3 py-1.5 text-xs font-medium text-on-action hover:bg-action-hover disabled:opacity-50"
            >
              Valider
            </button>
          </div>
        )}
      />
    </section>
  );
}
