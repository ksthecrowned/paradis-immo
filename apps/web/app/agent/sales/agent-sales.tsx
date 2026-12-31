'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DashboardPageHeader,
  ListDataTable,
  StatusBadge,
  UserIdentity,
  type ListColumn,
} from '@/components/dashboard';
import { ApiError } from '@/lib/api';
import {
  listManagedInquiries,
  saleStatusLabel,
  saleStatusTone,
  updateInquiryStatus,
  type PublicSaleInquiry,
  type SaleInquiryStatus,
} from '@/lib/agent/sales';
import { usePropertyTitles } from '@/hooks/use-property-titles';
import { useRequireSession } from '@/hooks/use-require-session';
import { ROUTES } from '@/lib/routes';
import Link from 'next/link';


const NEXT_STATUS: Partial<Record<SaleInquiryStatus, SaleInquiryStatus>> = {
  NEW: 'CONTACTED',
  CONTACTED: 'VISIT_SCHEDULED',
  VISIT_SCHEDULED: 'CLOSED',
};

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

export function AgentSalesPage(): React.JSX.Element {
  const propertyTitle = usePropertyTitles();
  const { ready } = useRequireSession();
  const [rows, setRows] = useState<PublicSaleInquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listManagedInquiries();
      setRows(data);
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger les demandes.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    void Promise.resolve().then(() => load());
  }, [load, ready]);

  const handleAdvance = useCallback(
    async (row: PublicSaleInquiry) => {
      const next = NEXT_STATUS[row.status];
      if (!next) return;
      setActionId(row.id);
      try {
        await updateInquiryStatus(row.id, next);
        await load();
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.message
            : 'Impossible de mettre à jour le statut.',
        );
      } finally {
        setActionId(null);
      }
    },
    [load],
  );

  const columns = useMemo<ListColumn<PublicSaleInquiry>[]>(
    () => [
      {
        key: 'createdAt',
        label: 'Date',
        sortable: true,
        render: (value) => formatDate(String(value)),
      },
      {
        key: 'propertyId',
        label: 'Bien',
        getFilterValue: (row) => propertyTitle(row.propertyId),
        render: (value) => (
          <span>{propertyTitle(String(value))}</span>
        ),
      },
      {
        key: 'userId',
        label: 'Acheteur',
        render: (_value, row) => (
          <UserIdentity
            name={row.buyer?.name}
            avatarUrl={row.buyer?.avatarUrl}
            fallbackName="Acheteur"
          />
        ),
      },
      {
        key: 'message',
        label: 'Message',
        className: 'hidden md:table-cell',
        render: (value) => (value ? String(value).slice(0, 60) : '—'),
      },
      {
        key: 'status',
        label: 'Statut',
        sortable: true,
        filterable: true,
        filterType: 'select',
        filterOptions: [
          { value: 'NEW', label: 'Nouveau' },
          { value: 'CONTACTED', label: 'Contacté' },
          { value: 'VISIT_SCHEDULED', label: 'Visite planifiée' },
          { value: 'CLOSED', label: 'Clôturé' },
        ],
        render: (value) => (
          <StatusBadge
            label={saleStatusLabel(String(value))}
            tone={saleStatusTone(String(value))}
          />
        ),
      },
    ],
    [propertyTitle],
  );

  return (
    <section className="space-y-6">
      <DashboardPageHeader
        title="Demandes de vente"
        actions={
          <Link
            href={ROUTES.agent.salesAgreements}
            className="text-sm font-medium text-accent-ink hover:underline"
          >
            Dossiers vente
          </Link>
        }
      />

      {error ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-base text-danger">
          {error}
        </div>
      ) : null}

      <ListDataTable
        data={rows}
        columns={columns}
        loading={loading}
        onRefresh={load}
        entityLabel="demandes"
        searchPlaceholder="Rechercher une demande…"
        emptyMessage="Aucune demande de vente."
        tableId="agent-sales-table"
        actions={(row) => {
          const next = NEXT_STATUS[row.status];
          const openHref = `${ROUTES.agent.salesAgreementsAdd}?saleInquiryId=${encodeURIComponent(row.id)}&propertyId=${encodeURIComponent(row.propertyId)}`;
          return (
            <div className="flex flex-wrap items-center gap-2">
              {row.status !== 'CLOSED' ? (
                <Link
                  href={openHref}
                  className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-active hover:bg-card-hover"
                >
                  Ouvrir un dossier
                </Link>
              ) : null}
              {next ? (
                <button
                  type="button"
                  disabled={actionId === row.id}
                  onClick={() => void handleAdvance(row)}
                  className="rounded-lg bg-action px-3 py-1.5 text-xs font-medium text-on-action hover:bg-action-hover disabled:opacity-50"
                >
                  → {saleStatusLabel(next)}
                </button>
              ) : null}
            </div>
          );
        }}
      />
    </section>
  );
}
