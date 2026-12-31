'use client';

import { StatusBadge } from '@/components/dashboard';
import { Button } from '@/components/primitives';
import { ApiError } from '@/lib/api';
import {
  createInspection,
  inspectionStatus,
  inspectionTitle,
  listInspections,
  type Inspection,
  type InspectionType,
} from '@/lib/inspections';
import { ROUTES } from '@/lib/routes';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

const TYPES: InspectionType[] = ['CHECK_IN', 'CHECK_OUT'];

export function InspectionsCard({
  leaseId,
  leaseStatus,
  role,
}: {
  leaseId: string;
  leaseStatus: string;
  role: 'owner' | 'agent';
}): React.JSX.Element {
  const router = useRouter();
  const [rows, setRows] = useState<Inspection[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<InspectionType | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await listInspections(leaseId));
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger les états des lieux.',
      );
    }
  }, [leaseId]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  async function start(type: InspectionType): Promise<void> {
    setBusy(type);
    setError(null);
    try {
      const created = await createInspection(leaseId, type);
      router.push(ROUTES[role].inspection(created.id));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'La création a échoué.',
      );
      setBusy(null);
    }
  }

  function canStart(type: InspectionType): boolean {
    if (type === 'CHECK_IN') {
      return ['PENDING_SIGNATURE', 'ACTIVE'].includes(leaseStatus);
    }
    return ['TERMINATING', 'TERMINATED'].includes(leaseStatus);
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
      <h2 className="text-[17px] font-bold text-active">États des lieux</h2>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}{' '}
          <button
            type="button"
            onClick={() => void load()}
            className="font-semibold underline"
          >
            Réessayer
          </button>
        </p>
      ) : null}
      {rows ? (
        <ul className="divide-y divide-border">
          {TYPES.map((type) => {
            const row = rows.find((item) => item.type === type);
            return (
              <li
                key={type}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div>
                  <p className="font-semibold text-active">
                    {type === 'CHECK_IN' ? 'Entrée' : 'Sortie'}
                  </p>
                  {row ? (
                    <div className="mt-1">
                      <StatusBadge {...inspectionStatus(row)} />
                    </div>
                  ) : (
                    <p className="text-sm text-muted">
                      {canStart(type)
                        ? 'Pas encore fait'
                        : type === 'CHECK_IN'
                          ? 'Pas fait à l’entrée'
                          : 'Possible une fois le congé donné'}
                    </p>
                  )}
                </div>
                {row ? (
                  <Link
                    href={ROUTES[role].inspection(row.id)}
                    aria-label={`Ouvrir l’${inspectionTitle(type).toLowerCase()}`}
                    className="inline-flex h-10 items-center rounded-lg border border-border px-3.5 text-sm font-semibold text-active hover:bg-card-hover"
                  >
                    Ouvrir
                  </Link>
                ) : canStart(type) ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busy === type}
                    disabled={busy !== null}
                    onClick={() => void start(type)}
                  >
                    Commencer
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : error ? null : (
        <p className="text-sm text-muted">Chargement…</p>
      )}
    </div>
  );
}
