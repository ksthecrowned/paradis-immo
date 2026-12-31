'use client';

import { StatusBadge } from '@/components/dashboard';
import { appDialog } from '@/components/dialogs/app-dialog';
import { FormField, Input } from '@/components/forms';
import { Button } from '@/components/primitives';
import { ApiError } from '@/lib/api';
import {
  compareInspections,
  conditionLabel,
  type InspectionGap,
} from '@/lib/inspections';
import {
  deductionStatusLabel,
  deductionStatusTone,
  proposeDeduction,
  removeDeduction,
  settleDeposit,
  updateDeduction,
  type PublicDepositSummary,
} from '@/lib/owner/deposits';
import { useEffect, useState, type FormEvent } from 'react';

const DATE = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export function DepositCard({
  deposit,
  onChanged,
}: {
  deposit: PublicDepositSummary;
  onChanged: () => Promise<void>;
}): React.JSX.Element {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gaps, setGaps] = useState<InspectionGap[]>([]);
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');

  const closing = ['TERMINATING', 'TERMINATED'].includes(deposit.leaseStatus);
  const settled = deposit.settlement !== null;
  const { leaseId } = deposit;

  useEffect(() => {
    if (!closing || settled) return;
    // Sans les deux états des lieux, il n'y a simplement rien à suggérer.
    compareInspections(leaseId)
      .then(setGaps)
      .catch(() => setGaps([]));
  }, [closing, leaseId, settled]);

  const money = (value: string | number): string =>
    `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Number(value))} FCFA`;
  const held = Number(deposit.heldAmount);
  const refund = held - Number(deposit.deductedTotal);
  const open = deposit.deductions.filter((d) => d.status !== 'ACCEPTED');
  const known = new Set(deposit.deductions.map((d) => d.label.toLowerCase()));
  const suggestions = gaps
    .map((gap) => ({ ...gap, title: `${gap.roomName}, ${gap.label}` }))
    .filter((gap) => !known.has(gap.title.toLowerCase()));

  async function run(name: string, task: () => Promise<unknown>): Promise<void> {
    setBusy(name);
    setError(null);
    try {
      await task();
      await onChanged();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'L’action n’a pas abouti. Réessayez.',
      );
    } finally {
      setBusy(null);
    }
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    const value = Number(amount.replace(/\D/g, ''));
    if (label.trim().length < 2 || value <= 0) {
      setError('Indiquez un motif et un montant.');
      return;
    }
    await run('add', async () => {
      await proposeDeduction(leaseId, { label: label.trim(), amount: value });
      setAdding(false);
      setLabel('');
      setAmount('');
    });
  }

  async function settle(): Promise<void> {
    const ok = await appDialog.confirm({
      title: `Rendre ${money(refund)} au locataire ?`,
      message:
        'Le dépôt sera soldé et ne pourra plus être modifié. La restitution apparaîtra dans les paiements, à confirmer une fois l’argent remis.',
      confirmLabel: 'Solder le dépôt',
    });
    if (ok) await run('settle', () => settleDeposit(leaseId));
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
      <h2 className="text-[17px] font-bold text-active">Dépôt de garantie</h2>
      <dl className="space-y-2 text-sm">
        <Row label="Prévu au bail" value={money(deposit.depositAmount)} />
        <Row label="Versé" value={money(held)} />
        {closing && Number(deposit.deductedTotal) > 0 ? (
          <Row label="Retenues" value={money(deposit.deductedTotal)} />
        ) : null}
        {closing ? (
          <Row
            label={settled ? 'Rendu' : 'À rendre'}
            value={money(
              settled ? deposit.settlement!.refundAmount : Math.max(0, refund),
            )}
            strong
          />
        ) : null}
      </dl>
      {settled ? (
        <p className="text-sm text-muted">
          Soldé
          {deposit.settlement!.settledAt
            ? ` le ${DATE.format(new Date(deposit.settlement!.settledAt))}`
            : ''}
          .
        </p>
      ) : closing && deposit.refundDeadline ? (
        <p className="text-sm text-muted">
          À rendre avant le {DATE.format(new Date(deposit.refundDeadline))}.
        </p>
      ) : !closing ? (
        <p className="text-sm text-muted">
          Les retenues et la restitution se font après le congé.
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}

      {deposit.deductions.length > 0 ? (
        <ul className="divide-y divide-border border-t border-border">
          {deposit.deductions.map((row) => (
            <li key={row.id} className="space-y-2 py-3">
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold text-active">{row.label}</p>
                <p className="whitespace-nowrap font-semibold text-active">
                  {money(row.amount)}
                </p>
              </div>
              <StatusBadge
                label={deductionStatusLabel(row.status)}
                tone={deductionStatusTone(row.status)}
              />
              {row.tenantComment ? (
                <p className="text-sm text-active">
                  Le locataire répond : « {row.tenantComment} »
                </p>
              ) : null}
              {row.contestable && !settled ? (
                <p className="text-sm text-muted">
                  Il peut répondre jusqu’au{' '}
                  {DATE.format(new Date(row.contestableUntil))}.
                </p>
              ) : null}
              {!settled && row.status !== 'ACCEPTED' ? (
                <div className="flex flex-wrap gap-2">
                  {row.contestable ? null : (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busy === `ok-${row.id}`}
                      disabled={busy !== null}
                      onClick={() =>
                        void run(`ok-${row.id}`, () =>
                          updateDeduction(row.id, { status: 'ACCEPTED' }),
                        )
                      }
                    >
                      Maintenir
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={busy === `no-${row.id}`}
                    disabled={busy !== null}
                    onClick={() =>
                      void run(`no-${row.id}`, () => removeDeduction(row.id))
                    }
                  >
                    Abandonner
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {closing && !settled && held > 0 ? (
        adding ? (
          <form onSubmit={(event) => void submit(event)} className="space-y-3">
            {suggestions.length > 0 ? (
              <div>
                <p className="text-sm text-muted">
                  Dégradé depuis l’entrée :
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {suggestions.map((gap) => (
                    <button
                      key={gap.title}
                      type="button"
                      onClick={() => setLabel(gap.title)}
                      className="rounded-lg border border-border px-3 py-2 text-left text-sm text-active hover:bg-card-hover"
                    >
                      {gap.title}
                      <span className="block text-[13px] text-muted">
                        {conditionLabel(gap.conditionIn)} à l’entrée,{' '}
                        {conditionLabel(gap.conditionOut).toLowerCase()} à la
                        sortie
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <FormField name="deduction-label" label="Motif">
              <Input
                id="deduction-label"
                value={label}
                maxLength={200}
                onChange={(event) => setLabel(event.target.value)}
              />
            </FormField>
            <FormField name="deduction-amount" label="Montant en FCFA">
              <Input
                id="deduction-amount"
                value={amount}
                inputMode="numeric"
                onChange={(event) =>
                  setAmount(
                    event.target.value
                      .replace(/\D/g, '')
                      .replace(/\B(?=(\d{3})+(?!\d))/g, ' '),
                  )
                }
              />
            </FormField>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm" loading={busy === 'add'}>
                Proposer la retenue
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setAdding(false)}
              >
                Annuler
              </Button>
            </div>
          </form>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            disabled={busy !== null}
            onClick={() => setAdding(true)}
          >
            Proposer une retenue
          </Button>
        )
      ) : null}

      {closing && !settled && !adding ? (
        <div className="space-y-2 border-t border-border pt-4">
          <Button
            loading={busy === 'settle'}
            disabled={busy !== null || open.length > 0}
            onClick={() => void settle()}
          >
            Solder le dépôt
          </Button>
          {open.length > 0 ? (
            <p className="text-sm text-muted">
              {open.length > 1
                ? `${open.length} retenues attendent une décision.`
                : 'Une retenue attend une décision.'}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Row({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}): React.JSX.Element {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd
        className={`whitespace-nowrap font-semibold text-active ${strong ? 'font-display text-xl' : ''}`}
      >
        {value}
      </dd>
    </div>
  );
}
