'use client';

import { DashIcon } from '@/components/dash-icon';
import { useRequireSession } from '@/hooks/use-require-session';
import { fetchAgentStats } from '@/lib/agent/stats';
import { ApiError } from '@/lib/api';
import {
  listArrears,
  sendLeaseReminder,
  type ArrearsRow,
} from '@/lib/owner/arrears';
import {
  listManagedMaintenance,
  maintenancePriorityLabel,
  maintenanceStatusLabel,
  type PublicMaintenanceTicket,
} from '@/lib/owner/maintenance';
import { listManagedPayments, type PublicPayment } from '@/lib/owner/payments';
import {
  formatCardPriceLabel,
  listManagedProperties,
  propertyCardModeLabel,
  propertyCoverUrl,
  propertyLocationLabel,
  type PublicProperty,
} from '@/lib/owner/properties';
import { fetchOwnerStats } from '@/lib/owner/stats';
import {
  formatOfferAmount,
  latestOffers,
  listManagedOffers,
  type SaleOffer,
} from '@/lib/sale-offers';
import { ROUTES } from '@/lib/routes';
import {
  confirmVisit,
  listManagedVisits,
  type PublicVisitBooking,
} from '@/lib/visits';
import { useSession } from 'next-auth/react';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { EmptyState } from './empty-state';
import { RevenueChart } from './revenue-chart';
import { StatusBadge } from './status-badge';

type Role = 'owner' | 'agent';

const ZONE = 'Africa/Brazzaville';
const PAYMENTS_LIMIT = 100;
/** Lignes montrées par nature, pour qu'aucune file ne masque les autres. */
const PER_KIND = 3;
const DAY_MS = 86_400_000;

interface Loaded<T> {
  data: T | null;
  error: string | null;
}

interface HomeData {
  arrears: Loaded<{ rows: ArrearsRow[]; total: number }>;
  visits: Loaded<PublicVisitBooking[]>;
  tickets: Loaded<PublicMaintenanceTicket[]>;
  offers: Loaded<SaleOffer[]>;
  payments: Loaded<PublicPayment[]>;
  properties: Loaded<PublicProperty[]>;
  counts: Loaded<{ leases: number; applications: number; cash: number }>;
}

async function attempt<T>(task: Promise<T>, fallback: string): Promise<Loaded<T>> {
  try {
    return { data: await task, error: null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof ApiError ? err.message : fallback,
    };
  }
}

async function loadHome(role: Role): Promise<HomeData> {
  const [arrears, visits, tickets, offers, payments, properties, counts] =
    await Promise.all([
      attempt(
        listArrears({ pageSize: 50 }).then((page) => ({
          rows: page.data,
          total: page.meta.total,
        })),
        'Impossible de charger les impayés.',
      ),
      attempt(listManagedVisits(), 'Impossible de charger les visites.'),
      attempt(listManagedMaintenance(), 'Impossible de charger la maintenance.'),
      attempt(listManagedOffers(), 'Impossible de charger les offres d’achat.'),
      attempt(
        listManagedPayments({ pageSize: PAYMENTS_LIMIT }).then((r) => r.data),
        'Impossible de charger les paiements.',
      ),
      attempt(listManagedProperties(), 'Impossible de charger les biens.'),
      attempt(
        role === 'agent'
          ? fetchAgentStats().then((s) => ({
              leases: s.activeLeases,
              applications: s.pendingApplications,
              cash: s.pendingCashValidations,
            }))
          : fetchOwnerStats().then((s) => ({
              leases: s.activeLeases,
              applications: s.pendingApplications,
              cash: 0,
            })),
        'Impossible de charger les indicateurs.',
      ),
    ]);
  return { arrears, visits, tickets, offers, payments, properties, counts };
}

function fcfa(amount: number): string {
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(amount)} FCFA`;
}

function format(iso: string | Date, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('fr-FR', { timeZone: ZONE, ...options }).format(
    new Date(iso),
  );
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Clé AAAA-MM-JJ dans le fuseau du marché. */
function dayKey(date: string | Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(
    new Date(date),
  );
}

function relativeDay(iso: string, now: Date): string {
  const key = dayKey(iso);
  if (key === dayKey(now)) return 'Aujourd’hui';
  if (key === dayKey(new Date(now.getTime() + DAY_MS))) return 'Demain';
  return capitalize(
    format(iso, { weekday: 'long', day: 'numeric', month: 'long' }),
  );
}

const CLOSED_TICKETS = new Set(['RESOLVED', 'CLOSED', 'CANCELLED']);
const PRIORITY_RANK: Record<string, number> = {
  URGENT: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

export function ManagementHome({ role }: { role: Role }): React.JSX.Element {
  const { ready } = useRequireSession();
  const { data: session } = useSession();
  const [home, setHome] = useState<HomeData | null>(null);
  const [reloadError, setReloadError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setHome(await loadHome(role));
  }, [role]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    void loadHome(role).then((next) => {
      if (!cancelled) setHome(next);
    });
    return () => {
      cancelled = true;
    };
  }, [ready, role]);

  const properties = useMemo(
    () => new Map((home?.properties.data ?? []).map((p) => [p.id, p])),
    [home],
  );

  if (!home) return <HomeSkeleton />;

  const now = new Date();
  const paths = ROUTES[role];
  const visitsHref = paths.visits;
  const upcoming = (home.visits.data ?? [])
    .filter(
      (v) =>
        v.slotStartAt &&
        (v.status === 'PENDING' || v.status === 'CONFIRMED') &&
        new Date(v.slotEndAt ?? v.slotStartAt) > now,
    )
    .sort((a, b) => a.slotStartAt!.localeCompare(b.slotStartAt!));
  const toConfirm = upcoming.filter((v) => v.status === 'PENDING');
  const late = home.arrears.data?.rows ?? [];
  const tickets = (home.tickets.data ?? [])
    .filter((t) => !CLOSED_TICKETS.has(t.status))
    .sort(
      (a, b) =>
        (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9),
    );
  // Une offre transmise au propriétaire n'attend plus l'agence.
  const offers = latestOffers(home.offers.data ?? []).filter(
    (offer) =>
      offer.canDecide &&
      !(offer.ownerDecisionRequired && offer.status === 'FORWARDED'),
  );
  const counts = home.counts.data;
  const taskCount =
    (home.arrears.data?.total ?? 0) +
    toConfirm.length +
    tickets.length +
    offers.length +
    (counts?.applications ?? 0) +
    (counts?.cash ?? 0);
  const name = session?.user?.name?.trim();
  const failures = [
    home.arrears.error,
    home.visits.error,
    home.tickets.error,
    home.offers.error,
    home.counts.error,
  ].filter((message): message is string => message !== null);

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[28px] font-bold leading-tight tracking-[-0.03em] text-foreground sm:text-[32px]">
            {greeting(now)}
            {name ? ` ${name}` : ''}
          </h1>
          <p className="mt-1 text-base text-muted">
            {capitalize(
              format(now, {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              }),
            )}
            .{' '}
            {taskCount === 0
              ? failures.length === 0
                ? 'Rien ne vous attend.'
                : ''
              : taskCount === 1
                ? 'Une action vous attend.'
                : `${taskCount} actions vous attendent.`}
          </p>
        </div>
        <Link
          href={role === 'agent' ? ROUTES.agent.portfolioAdd : ROUTES.owner.propertiesAdd}
          className="inline-flex h-11 items-center gap-2 rounded-lg bg-action px-4 text-sm font-semibold text-on-action transition-colors hover:bg-action-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <DashIcon icon="solar:add-circle-linear" width={19} height={19} />
          Ajouter un bien
        </Link>
      </header>

      <Figures
        role={role}
        home={home}
        now={now}
        upcoming={upcoming.length}
        toConfirm={toConfirm.length}
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-table">
          <div className="flex items-center justify-between gap-3 px-5 py-4">
            <h2 className="text-[17px] font-bold text-active">À traiter</h2>
            {taskCount > 0 ? (
              <span className="text-sm text-muted">
                {taskCount} action{taskCount > 1 ? 's' : ''}
              </span>
            ) : null}
          </div>
          {[...failures, reloadError].filter(Boolean).map((message) => (
            <p
              key={message}
              role="alert"
              className="border-t border-border bg-danger/8 px-5 py-3 text-sm text-danger"
            >
              {message}
            </p>
          ))}
          {taskCount === 0 && failures.length === 0 ? (
            <EmptyState
              compact
              title="Tout est à jour"
              description="Les loyers en retard, les visites et les demandes apparaîtront ici."
            />
          ) : null}
          {late.slice(0, PER_KIND).map((row) => (
            <TaskRow
              key={row.leaseId}
              href={paths.lease(row.leaseId)}
              property={properties.get(row.propertyId)}
              title={
                row.overdueCount > 1
                  ? `${row.overdueCount} loyers en retard`
                  : 'Loyer en retard'
              }
              badge={
                <StatusBadge
                  label={`${row.maxDaysOverdue} jour${row.maxDaysOverdue > 1 ? 's' : ''}`}
                  tone="danger"
                />
              }
              detail={`${row.tenantName ?? row.tenantPhone ?? 'Locataire'}, ${row.propertyTitle}, ${fcfa(Number(row.overdueAmount))}`}
              action={{
                label: 'Envoyer un rappel',
                done: 'Rappel envoyé',
                primary: true,
                run: async () => {
                  const result = await sendLeaseReminder(row.leaseId);
                  if (!result.sent) throw new Error('Le rappel n’est pas parti.');
                },
              }}
            />
          ))}
          {toConfirm.slice(0, PER_KIND).map((visit) => {
            const property = properties.get(visit.propertyId);
            return (
              <TaskRow
                key={visit.id}
                href={visitsHref}
                property={property}
                title="Visite à confirmer"
                badge={
                  <StatusBadge
                    label={`${relativeDay(visit.slotStartAt!, now)}, ${format(visit.slotStartAt!, { hour: '2-digit', minute: '2-digit' })}`}
                    tone="warning"
                  />
                }
                detail={`${visit.requesterName ?? 'Un visiteur'} veut voir ${property?.title ?? 'ce bien'}`}
                action={{
                  label: 'Confirmer',
                  done: 'Visite confirmée',
                  run: async () => {
                    await confirmVisit(visit.id);
                    // L'agenda et les chiffres suivent la confirmation.
                    await reload().catch(() =>
                      setReloadError(
                        'La visite est confirmée, mais la page n’a pas pu se mettre à jour.',
                      ),
                    );
                  },
                }}
              />
            );
          })}
          {offers.slice(0, PER_KIND).map((offer) => (
            <TaskRow
              key={offer.id}
              href={paths.saleOffer(offer.id)}
              property={properties.get(offer.propertyId)}
              title="Offre d’achat"
              badge={
                <StatusBadge
                  label={formatOfferAmount(offer.price)}
                  tone="warning"
                />
              }
              detail={`${offer.buyerName ?? 'Un acheteur'} veut acheter ${offer.propertyTitle ?? 'ce bien'}`}
              linkLabel="Répondre"
            />
          ))}
          {tickets.slice(0, PER_KIND).map((ticket) => {
            const property = properties.get(ticket.propertyId);
            return (
              <TaskRow
                key={ticket.id}
                href={paths.maintenanceTicket(ticket.id)}
                property={property}
                title={ticket.title}
                badge={
                  <StatusBadge
                    label={`Priorité ${maintenancePriorityLabel(ticket.priority).toLowerCase()}`}
                    tone={
                      ticket.priority === 'URGENT'
                        ? 'danger'
                        : ticket.priority === 'HIGH'
                          ? 'warning'
                          : 'neutral'
                    }
                  />
                }
                detail={[
                  property?.title,
                  maintenanceStatusLabel(ticket.status),
                ]
                  .filter(Boolean)
                  .join(', ')}
                linkLabel="Ouvrir"
              />
            );
          })}
          {counts && counts.cash > 0 ? (
            <QueueRow
              icon="solar:wallet-money-linear"
              label={`${counts.cash} paiement${counts.cash > 1 ? 's' : ''} en espèces à valider`}
              href={ROUTES.agent.paymentsValidation}
            />
          ) : null}
          {counts && counts.applications > 0 ? (
            <QueueRow
              icon="solar:users-group-rounded-linear"
              label={`${counts.applications} candidature${counts.applications > 1 ? 's' : ''} à examiner`}
              href={paths.applications}
            />
          ) : null}
          <MoreLinks
            items={[
              {
                hidden: (home.arrears.data?.total ?? 0) - PER_KIND,
                label: 'impayés',
                href: paths.arrears,
              },
              {
                hidden: toConfirm.length - PER_KIND,
                label: 'visites',
                href: visitsHref,
              },
              {
                hidden: offers.length - PER_KIND,
                label: 'offres d’achat',
                href: paths.saleOffers,
              },
              {
                hidden: tickets.length - PER_KIND,
                label: 'demandes de maintenance',
                href: paths.maintenance,
              },
            ]}
          />
        </section>

        <Agenda
          visits={upcoming}
          error={home.visits.error}
          properties={properties}
          href={visitsHref}
          now={now}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          {home.payments.error ? (
            <div className="flex h-full items-center justify-center rounded-2xl border border-border bg-table">
              <EmptyState
                compact
                title="Encaissements indisponibles"
                description={home.payments.error}
              />
            </div>
          ) : (
            <RevenueChart
              payments={home.payments.data ?? []}
              limit={PAYMENTS_LIMIT}
            />
          )}
        </div>
        <Spotlight
          role={role}
          properties={home.properties.data ?? []}
          error={home.properties.error}
        />
      </div>
    </section>
  );
}

function greeting(now: Date): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      hourCycle: 'h23',
      timeZone: ZONE,
    }).format(now),
  );
  return hour >= 18 || hour < 4 ? 'Bonsoir' : 'Bonjour';
}

function Figures({
  role,
  home,
  now,
  upcoming,
  toConfirm,
}: {
  role: Role;
  home: HomeData;
  now: Date;
  upcoming: number;
  toConfirm: number;
}): React.JSX.Element {
  const paths = ROUTES[role];
  const month = dayKey(now).slice(0, 7);
  const received = (home.payments.data ?? []).filter(
    (p) =>
      (p.status === 'VALIDATED' || p.status === 'PAID') &&
      !p.isDepositRefund &&
      dayKey(p.createdAt).startsWith(month),
  );
  const lateTotal = (home.arrears.data?.rows ?? []).reduce(
    (sum, row) => sum + Number(row.overdueAmount),
    0,
  );
  const lateCount = home.arrears.data?.total ?? 0;
  const rentals = (home.properties.data ?? []).filter(
    (p) => p.mode === 'RENT_LONG' && p.status !== 'ARCHIVED',
  ).length;

  return (
    <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 xl:grid-cols-4">
      <Figure
        href={paths.payments}
        icon="solar:wallet-money-linear"
        label={`Encaissé en ${format(now, { month: 'long' })}`}
        value={
          home.payments.data
            ? fcfa(received.reduce((sum, p) => sum + Number(p.amount), 0))
            : null
        }
        hint={`${received.length} paiement${received.length > 1 ? 's' : ''} validé${received.length > 1 ? 's' : ''}`}
      />
      <Figure
        href={paths.arrears}
        icon="solar:danger-circle-linear"
        label="En retard"
        value={home.arrears.data ? fcfa(lateTotal) : null}
        hint={
          lateCount === 0
            ? 'Aucun loyer en retard'
            : `${lateCount} locataire${lateCount > 1 ? 's' : ''}`
        }
        danger={lateCount > 0}
      />
      <Figure
        href={paths.leases}
        icon="solar:key-minimalistic-square-linear"
        label="Baux actifs"
        value={home.counts.data ? String(home.counts.data.leases) : null}
        hint={
          home.properties.data
            ? `${rentals} bien${rentals > 1 ? 's' : ''} en location longue`
            : undefined
        }
      />
      <Figure
        href={paths.visits}
        icon="solar:calendar-linear"
        label="Visites à venir"
        value={home.visits.data ? String(upcoming) : null}
        hint={
          toConfirm > 0 ? `dont ${toConfirm} à confirmer` : 'Toutes confirmées'
        }
      />
    </dl>
  );
}

function Figure({
  href,
  icon,
  label,
  value,
  hint,
  danger = false,
}: {
  href: string;
  icon: string;
  label: string;
  /** `null` : la donnée n'a pas pu être chargée, ce n'est pas un zéro. */
  value: string | null;
  hint?: string;
  danger?: boolean;
}): React.JSX.Element {
  return (
    <Link
      href={href}
      className="flex gap-3.5 bg-table px-5 py-4.5 transition-colors hover:bg-card-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-ink"
    >
      <span
        className={`flex size-10.5 shrink-0 items-center justify-center rounded-[10px] ${danger ? 'bg-danger/12 text-danger' : 'bg-success/12 text-accent-ink'}`}
      >
        <DashIcon icon={icon} width={22} height={22} />
      </span>
      <div className="min-w-0">
        <dt className="text-sm text-muted">{label}</dt>
        <dd
          className={`mt-0.5 whitespace-nowrap font-display text-2xl font-bold leading-tight tracking-[-0.03em] tabular-nums ${danger ? 'text-danger' : 'text-active'}`}
        >
          {value ?? '—'}
        </dd>
        <dd className="mt-0.5 text-sm text-muted">
          {value === null ? 'Indisponible' : hint}
        </dd>
      </div>
    </Link>
  );
}

function Thumb({
  property,
}: {
  property: PublicProperty | undefined;
}): React.JSX.Element {
  const cover = property ? propertyCoverUrl(property) : null;
  return cover ? (
    <Image
      src={cover}
      alt=""
      width={76}
      height={60}
      className="h-15 w-19 shrink-0 rounded-[9px] object-cover"
    />
  ) : (
    <span className="flex h-15 w-19 shrink-0 items-center justify-center rounded-[9px] bg-card-hover text-muted">
      <DashIcon icon="solar:home-2-linear" width={24} height={24} />
    </span>
  );
}

function TaskRow({
  href,
  property,
  title,
  badge,
  detail,
  action,
  linkLabel,
}: {
  href: string;
  property: PublicProperty | undefined;
  title: string;
  badge: React.ReactNode;
  detail: string;
  action?: {
    label: string;
    done: string;
    primary?: boolean;
    run: () => Promise<void>;
  };
  linkLabel?: string;
}): React.JSX.Element {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);

  async function handleRun(): Promise<void> {
    if (!action) return;
    setState('busy');
    setError(null);
    try {
      await action.run();
      setState('done');
    } catch (err) {
      setState('idle');
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'L’action n’a pas abouti.',
      );
    }
  }

  const button =
    'inline-flex h-10 items-center justify-center rounded-[9px] px-4 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink disabled:opacity-60 ';
  const outline =
    'border border-input-border bg-table text-active hover:bg-card-hover';

  return (
    <div className="flex flex-wrap items-center gap-4 border-t border-border px-5 py-3.5">
      <Thumb property={property} />
      <div className="min-w-0 flex-1 basis-60">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href={href}
            className="text-base font-semibold text-active hover:underline"
          >
            {title}
          </Link>
          {badge}
        </div>
        <p className="mt-0.5 text-[15px] text-muted">{detail}</p>
        {error ? (
          <p role="alert" className="mt-1 text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>
      <div aria-live="polite">
        {state === 'done' ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-success">
            <DashIcon icon="solar:check-circle-bold" width={20} height={20} />
            {action?.done}
          </span>
        ) : action ? (
          <button
            type="button"
            onClick={() => void handleRun()}
            disabled={state === 'busy'}
            className={
              button +
              (action.primary
                ? 'bg-action text-on-action hover:bg-action-hover'
                : outline)
            }
          >
            {state === 'busy' ? 'Un instant…' : action.label}
          </button>
        ) : (
          <Link href={href} className={button + outline}>
            {linkLabel}
          </Link>
        )}
      </div>
    </div>
  );
}

function QueueRow({
  icon,
  label,
  href,
}: {
  icon: string;
  label: string;
  href: string;
}): React.JSX.Element {
  return (
    <Link
      href={href}
      className="flex items-center gap-4 border-t border-border px-5 py-3.5 transition-colors hover:bg-card-hover"
    >
      <span className="flex h-12 w-19 shrink-0 items-center justify-center rounded-[9px] bg-success/12 text-accent-ink">
        <DashIcon icon={icon} width={22} height={22} />
      </span>
      <span className="flex-1 text-base font-semibold text-active">{label}</span>
      <DashIcon
        icon="solar:alt-arrow-right-linear"
        width={18}
        height={18}
        className="text-muted"
      />
    </Link>
  );
}

function MoreLinks({
  items,
}: {
  items: Array<{ hidden: number; label: string; href: string }>;
}): React.JSX.Element | null {
  const shown = items.filter((item) => item.hidden > 0);
  if (shown.length === 0) return null;
  return (
    <p className="flex flex-wrap gap-x-5 gap-y-1 border-t border-border px-5 py-3.5 text-sm">
      {shown.map((item) => (
        <Link
          key={item.label}
          href={item.href}
          className="font-semibold text-accent-ink hover:underline"
        >
          Voir tous les {item.label}
        </Link>
      ))}
    </p>
  );
}

function Agenda({
  visits,
  error,
  properties,
  href,
  now,
}: {
  visits: PublicVisitBooking[];
  error: string | null;
  properties: Map<string, PublicProperty>;
  href: string;
  now: Date;
}): React.JSX.Element {
  const busy = new Set(visits.map((v) => dayKey(v.slotStartAt!)));
  const days = Array.from(
    { length: 6 },
    (_, i) => new Date(now.getTime() + i * DAY_MS),
  );

  return (
    <section className="flex flex-col rounded-2xl border border-border bg-table">
      <div className="flex items-center justify-between px-5 pb-2.5 pt-4">
        <h2 className="text-[17px] font-bold text-active">Agenda</h2>
        <Link
          href={href}
          className="text-sm font-semibold text-accent-ink hover:underline"
        >
          Tout voir
        </Link>
      </div>
      <ol className="flex gap-1 px-3.5 pb-3.5">
        {days.map((day, index) => (
          <li
            key={day.toISOString()}
            className={`flex-1 rounded-[9px] pb-1.5 pt-2 text-center ${index === 0 ? 'bg-action text-on-action' : 'text-active'}`}
          >
            <div className={`text-[13px] ${index === 0 ? 'opacity-80' : 'text-muted'}`}>
              {format(day, { weekday: 'short' })}
            </div>
            <div className="mt-0.5 text-[17px] font-bold tabular-nums">
              {format(day, { day: 'numeric' })}
            </div>
            <div
              className={`mx-auto mt-1 size-[5px] rounded-full ${busy.has(dayKey(day)) ? (index === 0 ? 'bg-current' : 'bg-accent') : 'bg-transparent'}`}
              aria-label={busy.has(dayKey(day)) ? 'Visite prévue' : undefined}
            />
          </li>
        ))}
      </ol>
      {error ? (
        <p className="border-t border-border px-5 py-4 text-sm text-danger">
          {error}
        </p>
      ) : visits.length === 0 ? (
        <div className="flex flex-1 items-center justify-center border-t border-border">
          <EmptyState compact title="Aucune visite prévue" />
        </div>
      ) : (
        <ul>
          {visits.slice(0, 4).map((visit) => (
            <li
              key={visit.id}
              className="flex items-center gap-3.5 border-t border-border px-5 py-3"
            >
              <div className="w-12 shrink-0">
                <div className="font-bold tabular-nums text-active">
                  {format(visit.slotStartAt!, {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
                <div className="text-[13px] text-muted">
                  {format(visit.slotStartAt!, {
                    day: 'numeric',
                    month: 'short',
                  })}
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold text-active">
                  {properties.get(visit.propertyId)?.title ?? 'Visite'}
                </div>
                <div className="truncate text-sm text-muted">
                  {visit.requesterName ?? 'Visiteur'}
                </div>
              </div>
              <StatusBadge
                label={visit.status === 'CONFIRMED' ? 'Confirmée' : 'À confirmer'}
                tone={visit.status === 'CONFIRMED' ? 'success' : 'warning'}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Le bien le plus regardé parmi ceux en ligne, avec sa photo. */
function Spotlight({
  role,
  properties,
  error,
}: {
  role: Role;
  properties: PublicProperty[];
  error: string | null;
}): React.JSX.Element {
  const property = properties
    .filter((p) => p.status === 'ACTIVE' && propertyCoverUrl(p))
    .sort((a, b) => (b.viewCount ?? 0) - (a.viewCount ?? 0))[0];

  if (!property) {
    return (
      <div className="flex min-h-64 items-center justify-center rounded-2xl border border-border bg-table">
        <EmptyState
          compact
          title={error ? 'Biens indisponibles' : 'Aucune annonce en ligne'}
          description={error ?? 'Publiez un bien avec une photo pour le voir ici.'}
        />
      </div>
    );
  }

  const views = property.viewCount ?? 0;
  return (
    <Link
      href={ROUTES[role].property(property.id)}
      className="relative block min-h-72 overflow-hidden rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink"
    >
      <Image
        src={propertyCoverUrl(property)!}
        alt={property.title}
        fill
        sizes="(min-width: 1280px) 352px, 100vw"
        className="object-cover"
      />
      <span className="absolute inset-x-3 bottom-3 block rounded-[10px] bg-table px-4 py-3.5">
        <span className="flex items-center justify-between gap-3">
          <strong className="truncate text-base font-bold text-active">
            {property.title}
          </strong>
          <StatusBadge label={propertyCardModeLabel(property.mode)} tone="neutral" />
        </span>
        <span className="mt-0.5 block truncate text-sm text-muted">
          {propertyLocationLabel(property)}
        </span>
        <span className="mt-1.5 flex items-center justify-between gap-3 text-sm">
          <span className="font-semibold text-active">
            {formatCardPriceLabel(property)}
          </span>
          <span className="inline-flex items-center gap-1.5 text-muted">
            <DashIcon icon="solar:eye-linear" width={17} height={17} />
            {views} vue{views > 1 ? 's' : ''}
          </span>
        </span>
      </span>
    </Link>
  );
}

function HomeSkeleton(): React.JSX.Element {
  return (
    <div className="animate-pulse space-y-5" aria-busy="true">
      <div className="h-14 w-72 rounded-lg bg-card-hover" />
      <div className="h-24 rounded-2xl bg-card-hover" />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="h-96 rounded-2xl bg-card-hover" />
        <div className="h-96 rounded-2xl bg-card-hover" />
      </div>
    </div>
  );
}
