import { DashIcon } from '@/components/dash-icon';
import type { PublicRentScheduleEntry } from '@/lib/owner/leases';

const SHOWN = 11;

type State = 'paid' | 'partial' | 'late' | 'next';

const LOOK: Record<State, { className: string; icon: string; label: string }> = {
  paid: {
    className: 'bg-success/12 text-success',
    icon: 'solar:check-read-linear',
    label: 'payé',
  },
  partial: {
    className: 'bg-warning/12 text-warning',
    icon: 'solar:pie-chart-2-linear',
    label: 'payé en partie',
  },
  late: {
    className: 'bg-danger/12 text-danger',
    icon: 'solar:close-circle-linear',
    label: 'en retard',
  },
  next: {
    className: 'bg-search text-muted',
    icon: 'solar:clock-circle-linear',
    label: 'à venir',
  },
};

function stateOf(entry: PublicRentScheduleEntry, now: Date): State {
  if (entry.status === 'PAID') return 'paid';
  if (new Date(entry.dueDate) < now || entry.status === 'OVERDUE') {
    return Number(entry.amountPaid) > 0 ? 'partial' : 'late';
  }
  return 'next';
}

/** Les derniers loyers en un coup d'œil, un carreau par mois. */
export function PaymentMonths({
  schedule,
}: {
  schedule: PublicRentScheduleEntry[];
}): React.JSX.Element | null {
  const now = new Date();
  const rents = schedule
    .filter((entry) => entry.kind === 'RENT' && entry.status !== 'CANCELLED')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const nextIndex = rents.findIndex((entry) => stateOf(entry, now) === 'next');
  const end = nextIndex === -1 ? rents.length : nextIndex + 1;
  const shown = rents.slice(Math.max(0, end - SHOWN), end);
  if (shown.length === 0) return null;

  return (
    <div>
      <h3 className="text-[15px] font-bold text-active">Mois par mois</h3>
      <ol className="relative mt-3 flex gap-1.5 overflow-x-auto">
        {shown.map((entry) => {
          const look = LOOK[stateOf(entry, now)];
          const date = new Date(entry.dueDate);
          return (
            <li
              key={entry.id}
              className={`flex min-w-13 flex-1 flex-col items-center rounded-[9px] px-0.5 pb-2.5 pt-3 ${look.className}`}
            >
              <DashIcon icon={look.icon} width={18} height={18} />
              <span className="mt-1 text-sm font-semibold">
                {new Intl.DateTimeFormat('fr-FR', {
                  month: 'short',
                  timeZone: 'Africa/Brazzaville',
                }).format(date)}
              </span>
              <span className="sr-only">{look.label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
