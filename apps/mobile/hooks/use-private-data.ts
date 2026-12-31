import { ensureAuthenticated } from '@/lib/auth-guard';
import { getErrorMessage } from '@/lib/feedback';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

/** Charge les données d'un écran privé à chaque retour dessus. */
export function usePrivateData<T>(
  returnTo: string,
  fetcher: () => Promise<T>,
  fallback: string,
): {
  data: T | null;
  error: string | null;
  reload: () => Promise<void>;
  setData: (data: T) => void;
} {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(fetcher);
  latest.current = fetcher;

  const reload = useCallback(async () => {
    setError(null);
    try {
      setData(await latest.current());
    } catch (err) {
      setError(getErrorMessage(err, fallback));
    }
  }, [fallback]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        const ok = await ensureAuthenticated(router, returnTo);
        if (active && ok) await reload();
      })();
      return () => {
        active = false;
      };
    }, [reload, returnTo]),
  );

  return { data, error, reload, setData };
}
