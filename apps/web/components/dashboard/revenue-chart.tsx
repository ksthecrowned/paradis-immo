'use client';

import { useTheme } from '@/components/theme-provider';
import type { AdminActivitySeries } from '@/lib/admin/stats';
import {
  buildRevenueSeries,
  type ChartRangeKey,
  type PropertyModeSeries,
  type RevenueSeriesPoint,
} from '@/lib/dashboard/chart-series';
import { DASH_CHART_COLORS } from '@/lib/dash-icons';
import type { PublicPayment } from '@/lib/owner/payments';
import type { ThemeMode } from '@/lib/theme';
import type { ApexOptions } from 'apexcharts';
import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import { EmptyState } from './empty-state';

const ReactApexChart = dynamic(() => import('react-apexcharts'), { ssr: false });

const RANGE_LABELS: Record<ChartRangeKey, string> = {
  '1m': '1 mois',
  '6m': '6 mois',
  '1y': '1 an',
};

function ChartRangeToggle({
  range,
  onChange,
}: {
  range: ChartRangeKey;
  onChange: (r: ChartRangeKey) => void;
}): React.JSX.Element {
  return (
    <div className="inline-flex shrink-0 rounded-lg bg-card-hover p-1 text-xs font-medium">
      {(Object.keys(RANGE_LABELS) as ChartRangeKey[]).map((key) => (
        <button
          key={key}
          type="button"
          onClick={() => onChange(key)}
          className={
            'rounded-md px-2.5 py-1 transition-colors ' +
            (range === key
              ? 'bg-table text-active shadow-sm'
              : 'text-muted hover:text-active')
          }
        >
          {RANGE_LABELS[key]}
        </button>
      ))}
    </div>
  );
}

function chartPalette(theme: ThemeMode): { muted: string; border: string } {
  return theme === 'light'
    ? { muted: '#52605a', border: '#e1e7e4' }
    : { muted: '#a6b5ae', border: '#26342e' };
}

function buildComboOptions(
  categories: string[],
  theme: ThemeMode,
  yMax: number,
): ApexOptions {
  const palette = chartPalette(theme);
  return {
    chart: {
      type: 'line',
      toolbar: { show: false },
      background: 'transparent',
      fontFamily: 'inherit',
    },
    theme: { mode: theme },
    stroke: { width: [0, 3], curve: 'smooth' },
    colors: [DASH_CHART_COLORS.purple, DASH_CHART_COLORS.green],
    plotOptions: {
      bar: { columnWidth: '50%', borderRadius: 3 },
    },
    dataLabels: { enabled: false },
    legend: {
      position: 'bottom',
      horizontalAlign: 'center',
      labels: { colors: palette.muted },
      markers: { size: 4, offsetX: -2 },
      itemMargin: { horizontal: 12 },
    },
    xaxis: {
      categories,
      labels: { style: { colors: palette.muted, fontSize: '11px' } },
      axisBorder: { show: false },
      axisTicks: { show: false },
    },
    yaxis: [
      {
        min: 0,
        max: yMax > 0 ? undefined : 1,
        tickAmount: 4,
        labels: {
          style: { colors: palette.muted, fontSize: '11px' },
          formatter: (v) =>
            new Intl.NumberFormat('fr-FR', {
              notation: 'compact',
              maximumFractionDigits: 1,
            }).format(v),
        },
      },
      {
        opposite: true,
        min: 0,
        tickAmount: 4,
        labels: { style: { colors: palette.muted, fontSize: '11px' } },
      },
    ],
    grid: {
      borderColor: palette.border,
      strokeDashArray: 4,
      padding: { left: 8, right: 8 },
    },
    tooltip: { theme },
  };
}

function buildDonutOptions(theme: ThemeMode): ApexOptions {
  return {
    chart: { type: 'donut', background: 'transparent' },
    theme: { mode: theme },
    labels: ['Location courte', 'Location longue', 'Vente'],
    colors: [
      DASH_CHART_COLORS.purple,
      DASH_CHART_COLORS.blue,
      DASH_CHART_COLORS.green,
    ],
    legend: { show: false },
    dataLabels: { enabled: false },
    plotOptions: {
      pie: {
        donut: { size: '72%' },
      },
    },
    stroke: { width: 0 },
    tooltip: { theme },
  };
}

const EMPTY_MODE: PropertyModeSeries = {
  series: [0, 0, 0],
  rows: [
    { name: 'Location courte', count: 0, percent: '0%' },
    { name: 'Location longue', count: 0, percent: '0%' },
    { name: 'Vente', count: 0, percent: '0%' },
  ],
};

function formatXaf(value: number): string {
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(value)} FCFA`;
}

function buildRevenueOptions(
  categories: string[],
  theme: ThemeMode,
): ApexOptions {
  const palette = chartPalette(theme);
  return {
    chart: {
      type: 'bar',
      toolbar: { show: false },
      background: 'transparent',
      fontFamily: 'inherit',
    },
    theme: { mode: theme },
    colors: [theme === 'light' ? '#0c4a3a' : DASH_CHART_COLORS.green],
    plotOptions: {
      bar: {
        columnWidth: categories.length > 6 ? '52%' : '34%',
        borderRadius: 6,
        borderRadiusApplication: 'end',
      },
    },
    dataLabels: { enabled: false },
    states: { hover: { filter: { type: 'none' } } },
    xaxis: {
      categories,
      labels: { style: { colors: palette.muted, fontSize: '12px' } },
      axisBorder: { show: false },
      axisTicks: { show: false },
    },
    yaxis: {
      min: 0,
      tickAmount: 4,
      labels: {
        style: { colors: palette.muted, fontSize: '12px' },
        formatter: (v) =>
          new Intl.NumberFormat('fr-FR', {
            notation: 'compact',
            maximumFractionDigits: 1,
          }).format(v),
      },
    },
    grid: {
      borderColor: palette.border,
      strokeDashArray: 4,
      padding: { left: 4, right: 0, top: -12 },
    },
    tooltip: { theme, y: { formatter: formatXaf } },
  };
}

export function RevenueChart({
  payments = [],
  limit = 100,
}: {
  payments?: PublicPayment[];
  /** Taille de page demandée à l'API : au-delà, le total est partiel. */
  limit?: number;
}): React.JSX.Element {
  const { theme } = useTheme();
  const [range, setRange] = useState<ChartRangeKey>('6m');
  const data: RevenueSeriesPoint = useMemo(
    () => buildRevenueSeries(payments, range),
    [payments, range],
  );
  const total = data.revenue.reduce((sum, n) => sum + n, 0);
  const count = data.paymentCounts.reduce((sum, n) => sum + n, 0);
  const partial = payments.length >= limit;
  const options = useMemo(
    () => buildRevenueOptions(data.categories, theme),
    [data.categories, theme],
  );

  return (
    <div className="flex h-full flex-col rounded-2xl border border-border bg-table p-5 ">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-active">
            Revenus encaissés
          </h2>
          <p className="mt-2 font-display text-2xl font-bold tracking-[-0.03em] text-active tabular-nums">
            {formatXaf(total)}
          </p>
          <p className="mt-1 text-xs text-muted">
            {count} paiement{count > 1 ? 's' : ''} validé
            {count > 1 ? 's' : ''}
            {partial ? `, sur les ${limit} derniers paiements` : ''}
          </p>
        </div>
        <ChartRangeToggle range={range} onChange={setRange} />
      </div>
      {total === 0 ? (
        <div className="flex flex-1 items-center justify-center">
          <EmptyState
            compact
            title="Aucun encaissement sur la période"
            description="Les paiements validés alimentent ce graphique."
          />
        </div>
      ) : (
        <div className="mt-3 min-h-0 flex-1">
          <ReactApexChart
            key={`${theme}-${range}`}
            options={options}
            series={[{ name: 'Encaissé', data: data.revenue }]}
            type="bar"
            height={264}
          />
        </div>
      )}
    </div>
  );
}

const EMPTY_ACTIVITY: AdminActivitySeries = {
  categories: [],
  users: [],
  properties: [],
  paymentVolume: [],
  paymentCounts: [],
};

/** Platform activity: validated payment volume + new users (admin dashboard). */
export function AdminActivityChart({
  data = EMPTY_ACTIVITY,
  range,
  onRangeChange,
}: {
  data?: AdminActivitySeries;
  range: ChartRangeKey;
  onRangeChange: (range: ChartRangeKey) => void;
}): React.JSX.Element {
  const { theme } = useTheme();
  const yMax = Math.max(...data.paymentVolume, 0);
  const options = useMemo(
    () => buildComboOptions(data.categories, theme, yMax),
    [data.categories, theme, yMax],
  );
  const empty =
    data.categories.length === 0 ||
    (data.paymentVolume.every((n) => n === 0) &&
      data.users.every((n) => n === 0) &&
      data.properties.every((n) => n === 0));

  return (
    <div className="flex h-full flex-col rounded-2xl border border-border bg-table p-5 ">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-active">
            Activité plateforme
          </h3>
          <p className="mt-0.5 text-xs text-muted">
            Volume encaissé (validé) et inscriptions
          </p>
        </div>
        <ChartRangeToggle range={range} onChange={onRangeChange} />
      </div>
      {empty ? (
        <div className="flex h-70 items-center justify-center">
          <EmptyState compact title="Aucune activité sur la période" />
        </div>
      ) : (
        <div className="min-h-0 flex-1">
          <ReactApexChart
            key={`${theme}-${range}-${data.categories.join(',')}`}
            options={options}
            series={[
              {
                name: 'Volume (XAF)',
                type: 'column',
                data: data.paymentVolume,
              },
              {
                name: 'Inscriptions',
                type: 'line',
                data: data.users,
              },
            ]}
            type="line"
            height={280}
          />
        </div>
      )}
    </div>
  );
}

const MODE_COLORS = [
  DASH_CHART_COLORS.purple,
  DASH_CHART_COLORS.blue,
  DASH_CHART_COLORS.green,
] as const;

export function PropertyModeChart({
  data = EMPTY_MODE,
  emptyMessage = 'Aucun bien dans le portefeuille',
}: {
  data?: PropertyModeSeries;
  emptyMessage?: string;
}): React.JSX.Element {
  const { theme } = useTheme();
  const options = useMemo(() => buildDonutOptions(theme), [theme]);
  const total = data.series.reduce((sum, n) => sum + n, 0);

  return (
    <div className="flex h-full flex-col rounded-2xl border border-border bg-table p-5 ">
      <h2 className="text-base font-semibold text-active">Biens par mode</h2>
      {total === 0 ? (
        <div className="flex flex-1 items-center justify-center">
          <EmptyState compact title={emptyMessage} />
        </div>
      ) : (
        <>
          <div className="relative my-4">
            <ReactApexChart
              key={theme}
              options={options}
              series={[...data.series]}
              type="donut"
              height={190}
            />
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-2xl font-bold tracking-[-0.03em] text-active tabular-nums">
                {total}
              </span>
              <span className="text-xs text-muted">
                bien{total > 1 ? 's' : ''}
              </span>
            </div>
          </div>
          <ul className="mt-auto divide-y divide-border text-sm">
            {data.rows.map((row, index) => (
              <li key={row.name} className="flex items-center gap-2.5 py-2.5">
                <span
                  className="size-2.5 shrink-0 rounded-[3px]"
                  style={{ backgroundColor: MODE_COLORS[index] }}
                  aria-hidden
                />
                <span className="flex-1 text-muted">{row.name}</span>
                <span className="font-semibold text-active tabular-nums">
                  {row.count}
                </span>
                <span className="w-11 text-end text-muted tabular-nums">
                  {row.percent}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
