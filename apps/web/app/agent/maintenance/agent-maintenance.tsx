'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DashboardPageHeader,
  ListDataTable,
  StatusBadge,
  type ListColumn,
} from '@/components/dashboard';
import { Button } from '@/components/primitives';
import { ApiError } from '@/lib/api';
import {
  listManagedMaintenance,
  maintenancePriorityLabel,
  maintenanceStatusLabel,
  maintenanceStatusTone,
  type PublicMaintenanceTicket,
} from '@/lib/agent/maintenance';
import { ROUTES } from '@/lib/routes';
import { usePropertyTitles } from '@/hooks/use-property-titles';
import { useRequireSession } from '@/hooks/use-require-session';

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

export function AgentMaintenancePage(): React.JSX.Element {
  const router = useRouter();
  const { ready } = useRequireSession();
  const [rows, setRows] = useState<PublicMaintenanceTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const propertyTitle = usePropertyTitles();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listManagedMaintenance();
      setRows(data);
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger la maintenance.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    void Promise.resolve().then(() => load());
  }, [load, ready]);

  const columns = useMemo<ListColumn<PublicMaintenanceTicket>[]>(
    () => [
      {
        key: 'createdAt',
        label: 'Date',
        sortable: true,
        render: (value) => formatDate(String(value)),
      },
      {
        key: 'title',
        label: 'Titre',
        sortable: true,
        render: (_value, row) => (
          <Link
            href={ROUTES.agent.maintenanceTicket(row.id)}
            className="font-medium text-heading hover:text-accent-ink hover:underline"
          >
            {row.title}
          </Link>
        ),
      },
      {
        key: 'propertyId',
        label: 'Bien',
        getFilterValue: (row) => propertyTitle(row.propertyId),
        className: 'hidden sm:table-cell',
        render: (value) => (
          <Link
            href={ROUTES.agent.property(String(value))}
            className="font-medium text-active hover:text-accent-ink"
          >
            {propertyTitle(String(value))}
          </Link>
        ),
      },
      {
        key: 'priority',
        label: 'Priorité',
        sortable: true,
        render: (value) => maintenancePriorityLabel(String(value)),
      },
      {
        key: 'status',
        label: 'Statut',
        sortable: true,
        render: (value) => (
          <StatusBadge
            label={maintenanceStatusLabel(String(value))}
            tone={maintenanceStatusTone(String(value))}
          />
        ),
      },
    ],
    [propertyTitle],
  );

  return (
    <section className="space-y-6">
      <DashboardPageHeader
        title="Maintenance"
        actions={
          <Link href={ROUTES.agent.maintenanceAdd}>
            <Button type="button">Ouvrir un ticket</Button>
          </Link>
        }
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
        entityLabel="tickets"
        searchPlaceholder="Rechercher un ticket…"
        emptyMessage="Aucun ticket de maintenance."
        tableId="agent-maintenance-table"
        viewHref={(row) => ROUTES.agent.maintenanceTicket(row.id)}
        onRowClick={(row) => {
          router.push(ROUTES.agent.maintenanceTicket(row.id));
        }}
        actions={(row) => (
          <Link href={ROUTES.agent.maintenanceEdit(row.id)}>Modifier</Link>
        )}
      />
    </section>
  );
}
