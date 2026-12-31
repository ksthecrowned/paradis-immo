'use client';

import {
  ListDataTable,
  StatusBadge,
  type ListColumn,
} from '@/components/dashboard';
import { DashIcon } from '@/components/dash-icon';
import {
  formatCardPriceLabel,
  formatPropertyPrice,
  listingStatusLabel,
  listingStatusTone,
  propertyCardModeLabel,
  propertyCoverUrl,
  propertyLocationLabel,
  propertyStatusLabel,
  propertyStatusTone,
  propertyTypeIcon,
  type PropertyMode,
  type PublicProperty,
} from '@/lib/owner/properties';
import { ROUTES } from '@/lib/routes';
import { Icon } from '@iconify/react';
import Image from 'next/image';
import Link from 'next/link';
import { useMemo, useState } from 'react';

type Role = 'owner' | 'agent';
type ModeFilter = 'ALL' | PropertyMode;

const MODES: Array<{ key: ModeFilter; label: string }> = [
  { key: 'ALL', label: 'Tous' },
  { key: 'RENT_LONG', label: 'Location' },
  { key: 'SALE', label: 'Vente' },
  { key: 'RENT_SHORT', label: 'Séjour' },
];

const COLUMNS: ListColumn<PublicProperty>[] = [
  {
    key: 'title',
    label: 'Bien',
    sortable: true,
    render: (_value, row) => {
      const cover = propertyCoverUrl(row);
      return (
        <span className="flex items-center gap-3.5">
          {cover ? (
            <Image
              src={cover}
              alt=""
              width={72}
              height={54}
              className="h-13.5 w-18 shrink-0 rounded-lg object-cover"
            />
          ) : (
            <span className="flex h-13.5 w-18 shrink-0 items-center justify-center rounded-lg bg-card-hover text-muted">
              <Icon icon={propertyTypeIcon(row.type)} className="size-6" />
            </span>
          )}
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-base font-semibold text-active">
              {row.title}
              {row.isFeatured ? (
                <Icon
                  icon="solar:star-bold"
                  className="size-4 text-accent"
                  aria-label="À la une"
                />
              ) : null}
            </span>
            <span className="text-sm text-muted">{row.quartier.name}</span>
          </span>
        </span>
      );
    },
  },
  {
    key: 'mode',
    label: 'Type',
    sortable: true,
    render: (value) => propertyCardModeLabel(String(value)),
  },
  {
    key: 'price',
    label: 'Prix',
    sortable: true,
    render: (_value, row) => (
      <span className="whitespace-nowrap font-semibold tabular-nums">
        {formatPropertyPrice(row.price, row.currency, row.priceUnit)}
      </span>
    ),
  },
  {
    key: 'listingStatus',
    label: 'Situation',
    sortable: true,
    filterable: true,
    filterType: 'select',
    filterOptions: [
      { value: 'AVAILABLE', label: 'Disponible' },
      { value: 'AVAILABLE_SOON', label: 'Bientôt disponible' },
      { value: 'UNDER_OFFER', label: 'Sous offre' },
      { value: 'OCCUPIED', label: 'Occupé' },
      { value: 'SOLD', label: 'Vendu' },
      { value: 'DRAFT', label: 'Brouillon' },
      { value: 'PAUSED', label: 'En pause' },
      { value: 'ARCHIVED', label: 'Archivé' },
    ],
    // Une annonce hors ligne n'a pas de situation sur le marché à montrer.
    getFilterValue: (row) =>
      row.status === 'ACTIVE' ? (row.listingStatus ?? '') : row.status,
    render: (_value, row) =>
      row.status !== 'ACTIVE' ? (
        <StatusBadge
          label={propertyStatusLabel(row.status)}
          tone={propertyStatusTone(row.status)}
        />
      ) : row.listingStatus ? (
        <StatusBadge
          label={listingStatusLabel(row.listingStatus)}
          tone={listingStatusTone(row.listingStatus)}
        />
      ) : (
        <span className="text-muted">—</span>
      ),
  },
];

/** Liste des biens et aperçu du bien choisi, sans quitter la page. */
export function PropertyBrowser({
  role,
  rows,
  loading,
  onRefresh,
  emptyMessage,
  actions,
}: {
  role: Role;
  rows: PublicProperty[];
  loading: boolean;
  onRefresh: () => void;
  emptyMessage: React.ReactNode;
  actions?: (row: PublicProperty) => React.ReactNode;
}): React.JSX.Element {
  const [mode, setMode] = useState<ModeFilter>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const visible = useMemo(
    () => (mode === 'ALL' ? rows : rows.filter((row) => row.mode === mode)),
    [mode, rows],
  );
  const selected =
    visible.find((row) => row.id === selectedId) ?? visible[0] ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Type d’annonce">
        {MODES.map((item) => {
          const count =
            item.key === 'ALL'
              ? rows.length
              : rows.filter((row) => row.mode === item.key).length;
          const active = mode === item.key;
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={active}
              onClick={() => setMode(item.key)}
              className={`h-10 rounded-[9px] border px-4 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink ${active ? 'border-action bg-action text-on-action' : 'border-input-border bg-table text-active hover:bg-card-hover'}`}
            >
              {item.label}{' '}
              <span className={active ? 'opacity-75' : 'text-muted'}>{count}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0">
          <ListDataTable
            data={visible}
            columns={COLUMNS}
            loading={loading}
            searchPlaceholder="Rechercher un bien…"
            emptyMessage={
              rows.length > 0 ? 'Aucun bien de ce type.' : emptyMessage
            }
            entityLabel="biens"
            tableId={`${role}-properties-table`}
            onRefresh={onRefresh}
            onRowClick={(row) => setSelectedId(row.id)}
            selectedRowId={selected?.id}
            actions={actions}
          />
        </div>
        {selected ? <Preview role={role} property={selected} /> : null}
      </div>
    </div>
  );
}

function Preview({
  role,
  property,
}: {
  role: Role;
  property: PublicProperty;
}): React.JSX.Element {
  const cover = propertyCoverUrl(property);
  const paths = ROUTES[role];
  const facts = [
    property.bedrooms != null
      ? { icon: 'solar:bed-linear', text: `${property.bedrooms} ch.` }
      : null,
    property.bathrooms != null
      ? {
          icon: 'solar:bath-linear',
          text: `${property.bathrooms} bain${property.bathrooms > 1 ? 's' : ''}`,
        }
      : null,
    property.surface != null
      ? { icon: 'solar:ruler-angular-linear', text: `${property.surface} m²` }
      : null,
  ].filter((fact) => fact !== null);
  const rows: Array<[string, string]> = [
    ['Situation', listingStatusLabel(property.listingStatus)],
    [
      role === 'agent' ? 'Propriétaire' : 'Géré par',
      role === 'agent'
        ? property.ownerOrg.name
        : (property.organization?.name ?? property.ownerOrg.name),
    ],
    ['Agent', property.agent?.name ?? 'Non affecté'],
    ['Vues', String(property.viewCount ?? 0)],
  ];
  const button =
    'inline-flex h-11 items-center justify-center gap-2 rounded-[9px] text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink';

  return (
    <aside
      aria-label={`Aperçu de ${property.title}`}
      className="overflow-hidden rounded-2xl border border-border bg-table xl:sticky xl:top-24"
    >
      {cover ? (
        <div className="relative h-56">
          <Image
            src={cover}
            alt={property.title}
            fill
            sizes="(min-width: 1280px) 336px, 100vw"
            className="object-cover"
          />
        </div>
      ) : (
        <div className="flex h-40 flex-col items-center justify-center gap-2 bg-card-hover text-sm text-muted">
          <DashIcon icon="solar:camera-add-linear" width={28} height={28} />
          Aucune photo
        </div>
      )}
      <div className="p-5">
        <h2 className="font-display text-[22px] font-bold leading-tight tracking-[-0.02em] text-active">
          {property.title}
        </h2>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
          <DashIcon icon="solar:map-point-linear" width={18} height={18} />
          {propertyLocationLabel(property)}
        </p>
        <p className="mt-3 font-display text-[21px] font-bold tracking-[-0.02em] text-accent-ink">
          {formatCardPriceLabel(property)}
        </p>
        {facts.length > 0 ? (
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-y border-border py-3.5 text-[15px] text-active">
            {facts.map((fact) => (
              <li key={fact.icon} className="flex items-center gap-2">
                <DashIcon
                  icon={fact.icon}
                  width={20}
                  height={20}
                  className="text-accent-ink"
                />
                {fact.text}
              </li>
            ))}
          </ul>
        ) : null}
        <dl className="mt-4 space-y-2.5 text-[15px]">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-muted">{label}</dt>
              <dd className="truncate font-semibold text-active">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Link
            href={paths.propertyEdit(property.id)}
            className={`${button} border border-input-border text-active hover:bg-card-hover`}
          >
            <DashIcon icon="solar:pen-linear" width={18} height={18} />
            Modifier
          </Link>
          <Link
            href={paths.property(property.id)}
            className={`${button} bg-action text-on-action hover:bg-action-hover`}
          >
            Ouvrir la fiche
          </Link>
        </div>
      </div>
    </aside>
  );
}
