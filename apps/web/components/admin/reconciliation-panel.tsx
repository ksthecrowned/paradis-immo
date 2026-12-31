'use client';

import type { Guarded } from '@/components/admin/admin-finances-page';
import { EmptyState, Notice, PageState } from '@/components/dashboard';
import { FormField, Input, Select } from '@/components/forms';
import { Button } from '@/components/primitives';
import {
  GAP_LABELS,
  getRun,
  importStatement,
  listRuns,
  resolveGap,
  type GapKind,
  type RunDetail,
  type RunListItem,
} from '@/lib/admin/finance';
import { ApiError } from '@/lib/api';
import { useCallback, useEffect, useState } from 'react';

const DATE = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' });
const PROVIDERS: Record<string, string> = {
  AIRTEL: 'Airtel Money',
  MOMO: 'MTN MoMo',
};
const money = (amount: string | null): string =>
  amount === null ? 'Rien' : `${Number(amount).toLocaleString('fr-FR')} FCFA`;

const period = (run: { periodStart: string; periodEnd: string }): string =>
  `du ${DATE.format(new Date(run.periodStart))} au ${DATE.format(new Date(run.periodEnd))}`;

export function ReconciliationPanel({
  guarded,
}: {
  guarded: Guarded;
}): React.JSX.Element {
  const [runs, setRuns] = useState<RunListItem[] | null>(null);
  const [detail, setDetail] = useState<RunDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRuns(await guarded(listRuns));
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger les relevés.',
      );
    }
  }, [guarded]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  async function open(id: string): Promise<void> {
    setProblem(null);
    try {
      setDetail(await guarded(() => getRun(id)));
    } catch (err) {
      setProblem(
        err instanceof ApiError ? err.message : 'Ce relevé ne s’ouvre pas.',
      );
    }
  }

  async function toggle(id: string, resolved: boolean): Promise<void> {
    setProblem(null);
    try {
      await guarded(() => resolveGap(id, resolved));
      setDetail(
        (current) =>
          current && {
            ...current,
            lines: current.lines.map((line) =>
              line.id === id ? { ...line, resolved } : line,
            ),
          },
      );
    } catch (err) {
      setProblem(
        err instanceof ApiError ? err.message : 'L’écart n’a pas changé.',
      );
    }
  }

  if (detail) {
    return (
      <div className="space-y-5">
        <Button
          variant="secondary"
          onClick={() => {
            setDetail(null);
            void load();
          }}
        >
          Tous les relevés
        </Button>
        {problem ? <Notice tone="danger">{problem}</Notice> : null}
        <Detail run={detail} onToggle={(id, r) => void toggle(id, r)} />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="space-y-4">
        {problem ? <Notice tone="danger">{problem}</Notice> : null}
        {error || !runs ? (
          <PageState error={error} onRetry={() => void load()} />
        ) : runs.length === 0 ? (
          <EmptyState
            title="Aucun relevé importé"
            description="Importez le fichier d’un opérateur pour comparer ses opérations à nos paiements."
          />
        ) : (
          <ul className="divide-y divide-border rounded-2xl border border-border bg-table">
            {runs.map((run) => (
              <li key={run.id}>
                <button
                  type="button"
                  onClick={() => void open(run.id)}
                  className="flex w-full flex-wrap items-center gap-x-6 gap-y-2 px-4 py-4 text-left hover:bg-card-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink sm:px-5"
                >
                  <span className="min-w-56 flex-1">
                    <span className="block font-semibold text-active">
                      {PROVIDERS[run.provider] ?? run.provider}, {period(run)}
                    </span>
                    <span className="mt-1 block text-sm text-muted">
                      Opérations retrouvées : {run.summary.matched ?? 0} sur{' '}
                      {run.summary.rows ?? 0}
                    </span>
                  </span>
                  <span
                    className={`font-semibold ${run.open > 0 ? 'text-danger' : 'text-success'}`}
                  >
                    {run.open > 0
                      ? `${run.open} écart${run.open > 1 ? 's' : ''} à régler`
                      : 'Tout est réglé'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <ImportForm guarded={guarded} onImported={setDetail} />
    </div>
  );
}

function Detail({
  run,
  onToggle,
}: {
  run: RunDetail;
  onToggle: (id: string, resolved: boolean) => void;
}): React.JSX.Element {
  const kinds = (Object.keys(GAP_LABELS) as GapKind[]).filter((kind) =>
    run.lines.some((line) => line.kind === kind),
  );
  return (
    <>
      <div>
        <h2 className="text-xl font-bold text-active">
          {PROVIDERS[run.provider] ?? run.provider}, {period(run)}
        </h2>
        <p className="mt-1 text-muted">
          Opérations retrouvées dans nos paiements :{' '}
          {run.summary.matched ?? 0} sur {run.summary.rows ?? 0}.
        </p>
      </div>
      {kinds.length === 0 ? (
        <EmptyState
          title="Aucun écart"
          description="Le relevé et nos paiements disent la même chose."
        />
      ) : (
        kinds.map((kind) => (
          <div key={kind} className="rounded-2xl border border-border bg-table">
            <div className="border-b border-border px-4 py-4 sm:px-5">
              <h3 className="text-[17px] font-bold text-active">
                {GAP_LABELS[kind].title}
              </h3>
              <p className="mt-1 text-sm text-muted">{GAP_LABELS[kind].help}</p>
            </div>
            <ul className="divide-y divide-border">
              {run.lines
                .filter((line) => line.kind === kind)
                .map((line) => (
                  <li
                    key={line.id}
                    className={`flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4 sm:px-5 ${line.resolved ? 'opacity-60' : ''}`}
                  >
                    <span className="min-w-44 flex-1 select-all break-all font-semibold text-active">
                      {line.providerRef}
                    </span>
                    <dl className="flex gap-6 text-sm">
                      <div>
                        <dt className="text-muted">Opérateur</dt>
                        <dd className="font-semibold text-active">
                          {money(line.amountProvider)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted">Chez nous</dt>
                        <dd className="font-semibold text-active">
                          {money(line.amountDb)}
                        </dd>
                      </div>
                    </dl>
                    <Button
                      size="sm"
                      variant={line.resolved ? 'ghost' : 'secondary'}
                      onClick={() => onToggle(line.id, !line.resolved)}
                    >
                      {line.resolved ? 'Rouvrir' : 'Marquer comme réglé'}
                    </Button>
                  </li>
                ))}
            </ul>
          </div>
        ))
      )}
    </>
  );
}

function ImportForm({
  guarded,
  onImported,
}: {
  guarded: Guarded;
  onImported: (run: RunDetail) => void;
}): React.JSX.Element {
  const [provider, setProvider] = useState<'AIRTEL' | 'MOMO'>('MOMO');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(): Promise<void> {
    if (!file) return;
    setBusy(true);
    setProblem(null);
    try {
      const csv = await file.text();
      onImported(
        await guarded(() =>
          importStatement({
            provider,
            csv,
            periodStart: new Date(`${from}T00:00:00`).toISOString(),
            // Le dernier jour compte en entier.
            periodEnd: new Date(`${to}T23:59:59.999`).toISOString(),
          }),
        ),
      );
    } catch (err) {
      setProblem(
        err instanceof ApiError ? err.message : 'Le relevé n’a pas été lu.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="space-y-4 rounded-2xl border border-border bg-card p-5"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <h2 className="text-[17px] font-bold text-active">Importer un relevé</h2>
      <FormField name="provider" label="Opérateur">
        <Select
          id="provider"
          value={provider}
          onChange={(event) =>
            setProvider(event.target.value === 'AIRTEL' ? 'AIRTEL' : 'MOMO')
          }
        >
          <option value="MOMO">MTN MoMo</option>
          <option value="AIRTEL">Airtel Money</option>
        </Select>
      </FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField name="from" label="Du" required>
          <Input
            id="from"
            type="date"
            required
            max={to || undefined}
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </FormField>
        <FormField name="to" label="Au" required>
          <Input
            id="to"
            type="date"
            required
            min={from || undefined}
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </FormField>
      </div>
      <FormField name="statement" label="Fichier CSV" required>
        <Input
          id="statement"
          type="file"
          accept=".csv,text/csv"
          required
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
      </FormField>
      <p className="text-sm text-muted">
        Trois colonnes dans cet ordre : référence, montant, date.
      </p>
      {problem ? (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      ) : null}
      <Button
        type="submit"
        className="w-full"
        loading={busy}
        disabled={!file || !from || !to}
      >
        Comparer
      </Button>
    </form>
  );
}
