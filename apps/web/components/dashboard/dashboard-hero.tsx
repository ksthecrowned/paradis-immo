'use client';

import { DashIcon } from '@/components/dash-icon';
import { useSession } from 'next-auth/react';
import Link from 'next/link';

export interface HeroAction {
  label: string;
  href: string;
  icon: string;
}

/** Heure locale du marché, quel que soit le fuseau du navigateur. */
function greeting(now: Date): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      hourCycle: 'h23',
      timeZone: 'Africa/Brazzaville',
    }).format(now),
  );
  return hour >= 18 || hour < 4 ? 'Bonsoir' : 'Bonjour';
}

function today(now: Date): string {
  const text = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Africa/Brazzaville',
  }).format(now);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Bandeau d'accueil : qui, quel jour, ce qui attend, et par où commencer. */
export function DashboardHero({
  pending,
  actions,
}: {
  /** Nombre d'éléments à traiter, tous types confondus. */
  pending: number;
  actions: HeroAction[];
}): React.JSX.Element {
  const { data } = useSession();
  const now = new Date();
  const name = data?.user?.name?.trim();

  return (
    <div className="brand-panel relative isolate overflow-hidden rounded-2xl px-6 py-7 sm:px-8 sm:py-8">
      <svg
        viewBox="0 0 316 156"
        className="pointer-events-none absolute -inset-e-6 top-0 -z-10 hidden h-full md:block"
        aria-hidden
        focusable="false"
      >
        <g fill="#1f7a55" fillOpacity="0.55">
          <path d="M0 76A76 76 0 0 1 76 0V76Z" />
          <path d="M80 0H156V76H80Z" />
          <path d="M160 76A76 76 0 0 1 236 0V76Z" />
          <path d="M240 0A76 76 0 0 1 316 76H240Z" />
          <path d="M0 80H76A76 76 0 0 1 0 156Z" />
          <path d="M80 80A76 76 0 0 0 156 156V80Z" />
          <path d="M240 80H316V156H240Z" />
        </g>
        <path fill="#ffb627" d="M160 80H236V156H160Z" />
      </svg>
      <p className="text-sm text-muted">{today(now)}</p>
      <h1 className="mt-1.5 text-[28px] font-display font-extrabold leading-tight tracking-[-0.04em] sm:text-[34px]">
        {greeting(now)}
        {name ? ` ${name}` : ''}
      </h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
        {pending === 0
          ? 'Rien ne vous attend pour le moment.'
          : pending === 1
            ? 'Un élément demande votre attention.'
            : `${pending} éléments demandent votre attention.`}
      </p>
      <div className="mt-6 flex flex-wrap gap-2.5">
        {actions.map((action, index) => (
          <Link
            key={action.href}
            href={action.href}
            className={
              'inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white ' +
              (index === 0
                ? 'bg-action text-on-action hover:bg-action-hover'
                : 'bg-[#17604e] text-white hover:bg-[#1c6d59]')
            }
          >
            <DashIcon icon={action.icon} width={18} height={18} />
            {action.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
