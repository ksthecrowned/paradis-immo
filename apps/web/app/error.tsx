'use client';

import {
  StatusPage,
  statusPrimaryClass,
  statusSecondaryClass,
} from '@/components/status-page';
import { useEffect } from 'react';

export default function ErrorPage({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}): React.JSX.Element {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatusPage
      title="Cette page n’a pas pu s’afficher"
      description={
        error.digest
          ? `Réessayez dans un instant. Si cela continue, transmettez-nous la référence ${error.digest}.`
          : 'Réessayez dans un instant. Vos données ne sont pas perdues.'
      }
    >
      <button
        type="button"
        onClick={() => unstable_retry()}
        className={statusPrimaryClass}
      >
        Réessayer
      </button>
      {/* Navigation complète : repart d'un état propre après l'erreur. */}
      <button
        type="button"
        onClick={() => window.location.assign('/')}
        className={statusSecondaryClass}
      >
        Aller à l’accueil
      </button>
    </StatusPage>
  );
}
