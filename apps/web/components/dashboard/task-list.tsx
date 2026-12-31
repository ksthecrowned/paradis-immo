import { DashIcon } from '@/components/dash-icon';
import Link from 'next/link';
import { EmptyState } from './empty-state';

export interface DashboardTask {
  label: string;
  count: number;
  icon: string;
  href?: string;
  /** Met la ligne en avant : retard, échec, litige. */
  urgent?: boolean;
}

/** « À traiter » : les files non vides d'abord, les urgences en tête. */
export function TaskList({
  tasks,
  title = 'À traiter',
}: {
  tasks: DashboardTask[];
  title?: string;
}): React.JSX.Element {
  const open = tasks
    .filter((task) => task.count > 0)
    .sort(
      (a, b) =>
        Number(b.urgent ?? false) - Number(a.urgent ?? false) ||
        b.count - a.count,
    );

  return (
    <section className="flex h-full flex-col rounded-2xl border border-border bg-table shadow-card">
      <h2 className="px-5 pt-5 text-base font-semibold text-active">{title}</h2>
      {open.length === 0 ? (
        <div className="flex flex-1 items-center justify-center">
          <EmptyState
            compact
            title="Tout est à jour"
            description="Les nouvelles demandes apparaîtront ici."
          />
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-border px-2 pb-2">
          {open.map((task) => {
            const row = (
              <>
                <DashIcon
                  icon={task.icon}
                  width={20}
                  height={20}
                  className={
                    task.urgent ? 'shrink-0 text-danger' : 'shrink-0 text-muted'
                  }
                />
                <span className="min-w-0 flex-1 truncate text-sm text-active">
                  {task.label}
                </span>
                <span
                  className={
                    'min-w-7 rounded-full px-2 py-0.5 text-center text-xs font-bold tabular-nums ' +
                    (task.urgent
                      ? 'bg-danger/12 text-danger'
                      : 'bg-card-hover text-active')
                  }
                >
                  {task.count}
                </span>
              </>
            );
            const base = 'flex items-center gap-3 px-3 py-3.5';
            return (
              <li key={task.label}>
                {task.href ? (
                  <Link
                    href={task.href}
                    className={`${base} rounded-lg transition-colors hover:bg-card-hover/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink`}
                  >
                    {row}
                    <DashIcon
                      icon="solar:alt-arrow-right-linear"
                      width={16}
                      height={16}
                      className="shrink-0 text-muted"
                    />
                  </Link>
                ) : (
                  <div className={base}>{row}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
