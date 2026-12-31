'use client';

import { appDialog } from '@/components/dialogs/app-dialog';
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
  listPropertiesForModeration,
  moderateProperty,
  type ModerationPropertyRow,
} from '@/lib/admin/properties';
import {
  propertyModeLabel,
  propertyStatusLabel,
  propertyStatusTone,
  type PropertyStatus,
} from '@/lib/owner/properties';
import { useRequireSession } from '@/hooks/use-require-session';

export function AdminModerationPage(): React.JSX.Element {
  const { ready } = useRequireSession();
  const [rows, setRows] = useState<ModerationPropertyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listPropertiesForModeration();
      setRows(data);
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger les biens.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    void Promise.resolve().then(() => load());
  }, [load, ready]);

  const handleModerate = useCallback(
    async (id: string, status: PropertyStatus, label: string) => {
      let reason: string | undefined;
      if (status === 'ARCHIVED') {
        const enteredReason = await appDialog.prompt({
          title: 'Refuser cette annonce',
          message: 'Un motif est requis pour refuser cette annonce.',
          label: 'Motif du refus',
          placeholder: 'Expliquez pourquoi cette annonce est refusée',
          required: true,
          variant: 'danger',
          confirmLabel: 'Refuser l’annonce',
          multiline: true,
        });
        if (enteredReason === null) return;
        reason = enteredReason.trim();
      } else if (
        !(await appDialog.confirm({
          message: `${label} ce bien ?`,
          confirmLabel: label,
        }))
      ) {
        return;
      }
      setActionId(id);
      try {
        await moderateProperty(id, status, reason);
        await load();
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.message
            : 'Impossible de modérer le bien.',
        );
      } finally {
        setActionId(null);
      }
    },
    [load],
  );

  const columns = useMemo<ListColumn<ModerationPropertyRow>[]>(
    () => [
      { key: 'title', label: 'Titre', sortable: true },
      {
        key: 'mode',
        label: 'Mode',
        sortable: true,
        render: (value) => propertyModeLabel(String(value)),
      },
      {
        key: 'status',
        label: 'Statut',
        sortable: true,
        filterable: true,
        filterType: 'select',
        filterOptions: [
          { value: 'DRAFT', label: 'Brouillon' },
          { value: 'ACTIVE', label: 'Actif' },
          { value: 'PAUSED', label: 'En pause' },
          { value: 'ARCHIVED', label: 'Archivé' },
        ],
        render: (value) => (
          <StatusBadge
            label={propertyStatusLabel(String(value))}
            tone={propertyStatusTone(String(value))}
          />
        ),
      },
      {
        key: 'ownerId',
        label: 'Propriétaire',
        render: (_value, row) => (
          <UserIdentity
            name={row.owner.name}
            avatarUrl={row.owner.avatarUrl}
            fallbackName="Propriétaire"
          />
        ),
      },
    ],
    [],
  );

  return (
    <section className="space-y-6">
      <DashboardPageHeader title="Modération des biens" />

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
        entityLabel="biens"
        searchPlaceholder="Rechercher un bien…"
        emptyMessage="Aucun bien à modérer."
        tableId="admin-moderation-table"
        actions={(row) => (
          <>
            {row.status !== 'ACTIVE' ? (
              <button
                type="button"
                disabled={actionId === row.id}
                onClick={() => void handleModerate(row.id, 'ACTIVE', 'Activer')}
                className="rounded-lg bg-action px-3 py-1.5 text-xs font-medium text-on-action hover:bg-action-hover disabled:opacity-50"
              >
                Activer
              </button>
            ) : null}
            {row.status !== 'PAUSED' ? (
              <button
                type="button"
                disabled={actionId === row.id}
                onClick={() => void handleModerate(row.id, 'PAUSED', 'Mettre en pause')}
                className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted hover:bg-card-hover disabled:opacity-50"
              >
                Pause
              </button>
            ) : null}
            {row.status !== 'ARCHIVED' ? (
              <button
                type="button"
                disabled={actionId === row.id}
                onClick={() => void handleModerate(row.id, 'ARCHIVED', 'Archiver')}
                className="rounded-lg border border-danger/40 px-3 py-1.5 text-xs font-medium text-danger hover:bg-danger/10 disabled:opacity-50"
              >
                Archiver
              </button>
            ) : null}
          </>
        )}
      />
    </section>
  );
}
