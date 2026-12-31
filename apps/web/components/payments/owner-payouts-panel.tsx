'use client';

import { appDialog } from '@/components/dialogs/app-dialog';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ListDataTable,
  StatusBadge,
  type ListColumn,
} from '@/components/dashboard';
import { ApiError } from '@/lib/api';
import type { PaginatedMeta } from '@/lib/http/types';
import {
  getPayoutBalance,
  listMyPayouts,
  payoutStatusLabel,
  payoutStatusTone,
  requestPayout,
  type PayoutBalance,
  type PublicPayout,
} from '@/lib/owner/payouts';
import { ROUTES } from '@/lib/routes';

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

type Notice = { tone: 'success' | 'danger'; message: string } | null;

function errorNotice(err: unknown): Notice {
  if (!(err instanceof ApiError)) {
    return { tone: 'danger', message: 'Impossible de demander le reversement.' };
  }
  const body = (err.body ?? {}) as Record<string, unknown>;
  if (body.code === 'MINIMUM_PAYOUT_NOT_REACHED') {
    return {
      tone: 'danger',
      message: `Votre solde est de ${formatMoney(String(body.balance ?? 0), 'XAF')}. Il faut au moins ${formatMoney(String(body.minPayoutAmount ?? 0), 'XAF')} pour un reversement.`,
    };
  }
  if (body.code === 'NO_VERIFIED_PAYOUT_ACCOUNT') {
    return {
      tone: 'danger',
      message: 'Aucun compte de reversement vérifié. Ajoutez-en un puis vérifiez-le.',
    };
  }
  return { tone: 'danger', message: err.message };
}

/** Spec 05 — onglet « Reversements » de /owner/payments. */
export function OwnerPayoutsPanel(): React.JSX.Element {
  const [rows, setRows] = useState<PublicPayout[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<Notice>(null);
  const [requesting, setRequesting] = useState(false);
  const [balance, setBalance] = useState<PayoutBalance | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [result, solde] = await Promise.all([
        listMyPayouts({ page, pageSize }),
        getPayoutBalance(),
      ]);
      setBalance(solde);
      setRows(result.data);
      setMeta(result.meta);
      setNotice(null);
    } catch (err) {
      setNotice({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? err.message
            : 'Impossible de charger les reversements.',
      });
    } finally {
      setLoading(false);
    }
  }, [page, pageSize]);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  const handleRequest = useCallback(async () => {
    if (!balance) return;
    if (
      !(await appDialog.confirm({
        title: `Recevoir ${formatMoney(balance.balance, balance.currency)} ?`,
        message: 'Tout votre solde disponible partira vers votre compte de reversement.',
        confirmLabel: 'Demander le reversement',
      }))
    ) {
      return;
    }
    setRequesting(true);
    try {
      const payout = await requestPayout();
      setPage(1);
      await load();
      setNotice({
        tone: 'success',
        message:
          payout.status === 'PAID'
            ? `${formatMoney(payout.amount, payout.currency)} versés sur votre compte.`
            : `Reversement de ${formatMoney(payout.amount, payout.currency)} demandé. Vous serez prévenu quand l’argent partira.`,
      });
    } catch (err) {
      setNotice(errorNotice(err));
    } finally {
      setRequesting(false);
    }
  }, [balance, load]);

  const columns = useMemo<ListColumn<PublicPayout>[]>(
    () => [
      {
        key: 'createdAt',
        label: 'Date',
        sortable: true,
        render: (value) => formatDate(String(value)),
      },
      {
        key: 'amount',
        label: 'Montant',
        sortable: true,
        render: (_value, row) => formatMoney(row.amount, row.currency),
        getFilterValue: (row) => `${row.amount} ${row.currency}`,
      },
      {
        key: 'account',
        label: 'Compte',
        sortable: false,
        render: (_value, row) =>
          row.account
            ? `${row.account.type === 'BANK' ? 'Banque' : 'Mobile money'} · ${row.account.masked}`
            : '—',
        getFilterValue: (row) => row.account?.masked ?? '',
      },
      {
        key: 'kind',
        label: 'Type',
        sortable: true,
        render: (value) => (value === 'OWNER_NET' ? 'Net propriétaire' : String(value)),
        getFilterValue: (row) => (row.kind === 'OWNER_NET' ? 'Net propriétaire' : row.kind),
      },
      {
        key: 'status',
        label: 'Statut',
        sortable: true,
        render: (value) => (
          <StatusBadge
            label={payoutStatusLabel(String(value))}
            tone={payoutStatusTone(String(value))}
          />
        ),
      },
      {
        key: 'paidAt',
        label: 'Versé le',
        sortable: true,
        className: 'hidden sm:table-cell',
        render: (value) => (value ? formatDate(String(value)) : '—'),
      },
    ],
    [],
  );

  return (
    <section className="space-y-4">
      {balance ? <BalanceCard balance={balance} /> : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={requesting || !canRequest(balance)}
            onClick={() => void handleRequest()}
            className="rounded-lg bg-action px-4 py-2 text-sm font-medium text-on-action hover:bg-action-hover disabled:opacity-50"
          >
            {requesting ? 'Demande…' : 'Demander un reversement'}
          </button>
          <Link
            href={ROUTES.owner.settingsPayout}
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-active hover:bg-card-hover"
          >
            Comptes de reversement
          </Link>
        </div>
      </div>

      {notice ? (
        <div
          role="alert"
          className={
            notice.tone === 'success'
              ? 'rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-sm text-success'
              : 'rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger'
          }
        >
          {notice.message}
        </div>
      ) : null}

      <ListDataTable
        data={rows}
        columns={columns}
        loading={loading}
        onRefresh={load}
        entityLabel="reversements"
        searchPlaceholder="Rechercher un reversement…"
        emptyMessage="Aucun reversement pour l’instant."
        tableId="owner-payouts-table"
        totalCount={meta?.total}
        totalPages={meta?.totalPages}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        serverSide
        enableClientFilters
      />
    </section>
  );
}

function canRequest(balance: PayoutBalance | null): boolean {
  return (
    balance !== null &&
    balance.hasVerifiedAccount &&
    Number(balance.pendingAmount) === 0 &&
    Number(balance.balance) > 0 &&
    Number(balance.balance) >= Number(balance.minPayoutAmount)
  );
}

/** Ce que le propriétaire peut recevoir, et ce qui retient le reste. */
function BalanceCard({
  balance,
}: {
  balance: PayoutBalance;
}): React.JSX.Element {
  const money = (value: string): string => formatMoney(value, balance.currency);
  const next = !balance.hasVerifiedAccount
    ? 'Ajoutez un compte de reversement et faites-le vérifier pour recevoir cette somme.'
    : Number(balance.pendingAmount) > 0
      ? `${money(balance.pendingAmount)} sont déjà en route vers votre compte.`
      : Number(balance.balance) < Number(balance.minPayoutAmount)
        ? `Un reversement part à partir de ${money(balance.minPayoutAmount)}.`
        : balance.payoutFrequency === 'MONTHLY'
          ? 'Le reversement part tout seul le 10 du mois. Vous pouvez aussi le demander maintenant.'
          : 'Demandez le reversement quand vous le souhaitez.';
  const held = [
    { label: 'Dépôts de garantie gardés', value: balance.heldDeposits },
    { label: 'Paiements contestés', value: balance.disputedAmount },
  ].filter((row) => Number(row.value) !== 0);

  return (
    <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-5 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div className="max-w-md">
        <p className="text-sm text-muted">Solde disponible</p>
        <p className="mt-1 font-display text-3xl font-bold text-active">
          {money(balance.balance)}
        </p>
        <p className="mt-2 text-sm text-muted">{next}</p>
      </div>
      {held.length > 0 ? (
        <dl className="space-y-2 text-sm">
          {held.map((row) => (
            <div key={row.label} className="flex justify-between gap-8">
              <dt className="text-muted">{row.label}</dt>
              <dd className="font-semibold text-active">{money(row.value)}</dd>
            </div>
          ))}
          <p className="max-w-xs text-muted">
            Ces sommes ne sont pas dans votre solde.
          </p>
        </dl>
      ) : null}
    </div>
  );
}
