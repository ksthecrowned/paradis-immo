'use client';

import { appDialog } from '@/components/dialogs/app-dialog';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { DashboardPageHeader, TableActionMenu } from '@/components/dashboard';
import { PropertyBrowser } from '@/components/properties/property-browser';
import { Button } from '@/components/primitives';
import { ApiErrorBanner } from '@/components/forms';
import { ApiError } from '@/lib/api';
import {
  archiveProperty,
  listMyProperties,
  publishProperty,
  type PublicProperty,
} from '@/lib/owner/properties';
import { ROUTES } from '@/lib/routes';
import { useRequireSession } from '@/hooks/use-require-session';

export function OwnerPropertiesPage(): React.JSX.Element {
  const { ready } = useRequireSession();
  const [rows, setRows] = useState<PublicProperty[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listMyProperties();
      setRows(data);
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger vos biens.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    void Promise.resolve().then(() => load());
  }, [load, ready]);

  const handlePublish = useCallback(
    async (id: string) => {
      setActionId(id);
      try {
        await publishProperty(id);
        await load();
        setError(null);
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.message
            : 'Impossible de publier le bien.',
        );
      } finally {
        setActionId(null);
      }
    },
    [load],
  );

  const handleArchive = useCallback(
    async (id: string) => {
      if (!await appDialog.confirm({ message: 'Archiver ce bien ?' })) return;
      setActionId(id);
      try {
        await archiveProperty(id);
        await load();
        setError(null);
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.message
            : 'Impossible d’archiver le bien.',
        );
      } finally {
        setActionId(null);
      }
    },
    [load],
  );

  if (!ready) {
    return (
      <p className="text-sm text-muted">Chargement de la session…</p>
    );
  }

  return (
    <div>
      <DashboardPageHeader
        title="Mes biens"
        actions={
          <Link href={ROUTES.owner.propertiesAdd}>
            <Button icon="mdi:plus" variant="primary">
              Ajouter un bien
            </Button>
          </Link>
        }
      />

      <ApiErrorBanner message={error} />

      <PropertyBrowser
        role="owner"
        rows={rows}
        loading={loading}
        emptyMessage={
          <div className="flex flex-col items-center gap-3 py-6">
            <Icon
              icon="mdi:home-city-outline"
              className="h-12 w-12 text-muted"
            />
            <p className="text-sm text-muted">
              Vous n’avez pas encore de bien.
            </p>
            <Link href={ROUTES.owner.propertiesAdd}>
              <Button icon="mdi:plus" variant="primary">
                Ajouter un bien
              </Button>
            </Link>
          </div>
        }
        onRefresh={() => void load()}
        actions={(row) => {
          const canPublish = row.status === 'DRAFT' || row.status === 'PAUSED';
          const canArchive = row.status !== 'ARCHIVED';
          return (
            <TableActionMenu
              viewHref={ROUTES.owner.property(row.id)}
              viewLabel="Voir le bien"
              items={[
                {
                  icon: 'solar:pen-linear',
                  label: 'Éditer',
                  href: ROUTES.owner.propertyEdit(row.id),
                },
                ...(canPublish
                  ? [
                      {
                        icon: 'solar:upload-square-linear',
                        label: 'Publier',
                        onSelect: () => void handlePublish(row.id),
                        disabled: actionId === row.id,
                      } as const,
                    ]
                  : []),
                ...(canArchive
                  ? [
                      {
                        icon: 'solar:archive-down-minimlistic-linear',
                        label: 'Archiver',
                        destructive: true,
                        onSelect: () => void handleArchive(row.id),
                        disabled: actionId === row.id,
                      } as const,
                    ]
                  : []),
              ]}
            />
          );
        }}
      />
    </div>
  );
}
