import { Button } from '@/components/primitives';

/** Attente ou erreur d'une page entière, avec une reprise possible. */
export function PageState({
  error,
  onRetry,
}: {
  error?: string | null;
  onRetry?: () => void;
}): React.JSX.Element {
  if (!error) {
    return (
      <p role="status" className="text-muted">
        Chargement…
      </p>
    );
  }
  return (
    <div role="alert" className="space-y-3 text-danger">
      <p>{error}</p>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          Réessayer
        </Button>
      ) : null}
    </div>
  );
}

/** Message après une action, sans déplacer la page. */
export function Notice({
  tone,
  children,
}: {
  tone: 'success' | 'danger';
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={
        tone === 'danger'
          ? 'rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-danger'
          : 'rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-active'
      }
    >
      {children}
    </div>
  );
}
