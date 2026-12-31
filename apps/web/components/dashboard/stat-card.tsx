'use client';

import { DashIcon } from '@/components/dash-icon';
import type { DashIconName } from '@/lib/dash-icons';
import Link from 'next/link';

export interface StatCardProps {
  label: string;
  value: number | string | null;
  icon?: DashIconName;
  /** Couleur de l'icône (hex). */
  iconColor?: string;
  href?: string;
  /** Précision courte sous la valeur. */
  hint?: string;
}

export function StatCard({
  label,
  value,
  icon,
  iconColor,
  href,
  hint,
}: StatCardProps): React.JSX.Element {
  const inner = (
    <div className="flex h-full flex-col gap-4 rounded-2xl border border-border bg-table p-5 shadow-card transition-colors group-hover:border-accent-ink/35">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-muted">{label}</p>
        {icon ? (
          <DashIcon
            icon={icon}
            width={22}
            height={22}
            className="shrink-0"
            {...(iconColor ? { color: iconColor } : {})}
          />
        ) : null}
      </div>
      <div>
        <p className="font-display text-[32px] font-bold leading-none tracking-[-0.04em] text-active tabular-nums">
          {value === null || value === undefined ? '—' : String(value)}
        </p>
        {hint ? <p className="mt-2 text-xs text-muted">{hint}</p> : null}
      </div>
    </div>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="group block h-full rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink"
      >
        {inner}
      </Link>
    );
  }
  return inner;
}
