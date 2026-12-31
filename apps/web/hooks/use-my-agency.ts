'use client';

import { ApiError } from '@/lib/api';
import { listMyOrganizations, type PublicOrganization } from '@/lib/me';
import { useCallback, useEffect, useState } from 'react';

/** L'agence de l'utilisateur, celle qu'il gère en premier. */
export function useMyAgency(ready: boolean): {
  agency: PublicOrganization | null;
  isManager: boolean;
  loading: boolean;
  error: string | null;
  reload: () => void;
} {
  const [agency, setAgency] = useState<PublicOrganization | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = (await listMyOrganizations()).filter(
        (org) => org.memberRole !== 'OWNER',
      );
      setAgency(
        rows.find((org) => org.memberRole === 'ADMIN') ?? rows[0] ?? null,
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger votre agence.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (ready) void Promise.resolve().then(load);
  }, [load, ready]);

  return {
    agency,
    isManager: agency?.memberRole === 'ADMIN',
    loading,
    error,
    reload: () => void load(),
  };
}
