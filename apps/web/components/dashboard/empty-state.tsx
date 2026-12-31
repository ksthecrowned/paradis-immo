import type { ReactNode } from 'react';

/** Trois carreaux de claustra : le motif de marque en guise d'illustration. */
function ClaustraMotif({ size }: { size: number }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 92 60"
      width={size}
      height={(size * 60) / 92}
      aria-hidden
      focusable="false"
    >
      <path
        className="fill-border"
        d="M0 28A28 28 0 0 1 28 0V28ZM32 0H60V28H32ZM64 0A28 28 0 0 1 92 28H64ZM0 32H28A28 28 0 0 1 0 60ZM64 32H92A28 28 0 0 1 64 60Z"
      />
      <path className="fill-accent" d="M32 32H60V60H32Z" />
    </svg>
  );
}

export interface EmptyStateProps {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}

/** État vide commun : ce qui manque, puis quoi faire. */
export function EmptyState({
  title,
  description,
  action,
  compact = false,
}: EmptyStateProps): React.JSX.Element {
  return (
    <div
      className={`flex flex-col items-center justify-center px-6 text-center ${compact ? 'py-9' : 'py-16'}`}
    >
      <ClaustraMotif size={compact ? 56 : 80} />
      <div
        className={`mt-5 max-w-sm text-balance font-semibold text-active ${compact ? 'text-sm' : 'text-base'}`}
      >
        {title}
      </div>
      {description ? (
        <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
