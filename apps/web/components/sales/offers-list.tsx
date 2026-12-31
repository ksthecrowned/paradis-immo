'use client';

import {
  DashboardPageHeader,
  ListDataTable,
  StatusBadge,
  type ListColumn,
} from '@/components/dashboard';
import { useRequireSession } from '@/hooks/use-require-session';
import { ApiError } from '@/lib/api';
import { ROUTES } from '@/lib/routes';
import {
  formatOfferAmount,
  latestOffers,
  listManagedOffers,
  offerStatus,
  type SaleOffer,
} from '@/lib/sale-offers';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

const DATE = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const COLUMNS: ListColumn<SaleOffer>[] = [
  {
    key: 'propertyTitle',
    label: 'Bien',
    sortable: true,
    render: (_value, row) => (
      <div>
        <p className="font-semibold text-active">{row.propertyTitle ?? 'Bien'}</p>
        <p className="text-sm text-muted">{row.buyerName ?? 'Acheteur'}</p>
        <div className="mt-1.5 sm:hidden">
          <StatusBadge {...offerStatus(row)} />
        </div>
      </div>
    ),
    getFilterValue: (row) => `${row.propertyTitle ?? ''} ${row.buyerName ?? ''}`,
  },
  {
    key: 'price',
    label: 'Dernier prix',
    sortable: true,
    render: (_value, row) => (
      <div className="whitespace-nowrap">
        <p className="font-semibold text-active">{formatOfferAmount(row.price)}</p>
        <p className="text-sm text-muted">
          {row.authorSide === 'BUYER' ? 'de l’acheteur' : 'du vendeur'}
        </p>
      </div>
    ),
  },
  {
    key: 'createdAt',
    label: 'Date',
    sortable: true,
    className: 'hidden md:table-cell',
    render: (value) => DATE.format(new Date(String(value))),
  },
  {
    key: 'status',
    label: 'Situation',
    className: 'hidden sm:table-cell',
    render: (_value, row) => <StatusBadge {...offerStatus(row)} />,
  },
];

export function OffersList({
  role,
}: {
  role: 'owner' | 'agent';
}): React.JSX.Element {
  const { ready } = useRequireSession();
  const router = useRouter();
  const [rows, setRows] = useState<SaleOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(latestOffers(await listManagedOffers()));
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger les offres.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    void Promise.resolve().then(() => load());
  }, [load, ready]);

  return (
    <section className="space-y-6">
      <DashboardPageHeader title="Offres d’achat" />
      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-danger"
        >
          {error}
        </p>
      ) : (
        <ListDataTable
          data={rows}
          columns={COLUMNS}
          loading={loading}
          onRefresh={load}
          onRowClick={(row) => router.push(ROUTES[role].saleOffer(row.id))}
          entityLabel="offres"
          searchPlaceholder="Rechercher un bien ou un acheteur…"
          emptyMessage="Aucune offre pour le moment. Les acheteurs les envoient depuis l’application."
          tableId={`${role}-offers-table`}
        />
      )}
    </section>
  );
}
