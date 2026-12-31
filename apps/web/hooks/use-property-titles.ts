'use client';

import { listManagedProperties } from '@/lib/owner/properties';
import { useSession } from 'next-auth/react';
import { useCallback, useEffect, useState } from 'react';

type Titles = ReadonlyMap<string, string>;

const EMPTY: Titles = new Map();
const TTL_MS = 60_000;
/** Une seule requête partagée, liée au compte pour ne rien laisser fuiter. */
let cache: { userId: string; at: number; titles: Promise<Titles> } | null =
  null;

function loadTitles(userId: string): Promise<Titles> {
  if (cache?.userId === userId && Date.now() - cache.at < TTL_MS) {
    return cache.titles;
  }
  const titles = listManagedProperties().then(
    (rows) => new Map(rows.map((p) => [p.id, p.title])),
  );
  cache = { userId, at: Date.now(), titles };
  titles.catch(() => {
    if (cache?.titles === titles) cache = null;
  });
  return titles;
}

/** Nom d'un bien à partir de son identifiant, pour les listes. */
export function usePropertyTitles(): (propertyId: string | null | undefined) => string {
  const { data } = useSession();
  const userId = data?.user?.id;
  const [titles, setTitles] = useState<Titles>(EMPTY);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    loadTitles(userId)
      .then((next) => {
        if (!cancelled) setTitles(next);
      })
      .catch(() => {
        /* Les listes restent utilisables : le nom retombe sur « Bien ». */
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  return useCallback(
    (propertyId) =>
      propertyId ? (titles.get(propertyId) ?? 'Bien') : '—',
    [titles],
  );
}
