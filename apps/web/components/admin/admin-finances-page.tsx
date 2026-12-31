'use client';

import {
  DashboardPageHeader,
  EmptyState,
  Notice,
  PageState,
  StatusBadge,
} from '@/components/dashboard';
import { FilterTabs } from '@/components/dashboard/filter-tabs';
import { ReconciliationPanel } from '@/components/admin/reconciliation-panel';
import { TotpGate } from '@/components/admin/totp-gate';
import { appDialog } from '@/components/dialogs/app-dialog';
import { Select } from '@/components/forms';
import { Button } from '@/components/primitives';
import { useRequireSession } from '@/hooks/use-require-session';
import {
  confirmPayout,
  failPayout,
  isCodeRequired,
  listAccountsToVerify,
  listPayouts,
  retryPayout,
  setFinanceCode,
  verifyAccount,
  type AccountToVerify,
  type AdminPayout,
} from '@/lib/admin/finance';
import { ApiError } from '@/lib/api';
import { payoutStatusLabel, payoutStatusTone } from '@/lib/owner/payouts';
import { useCallback, useEffect, useState } from 'react';

const DATE = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' });
const PAGE_SIZE = 20;

export const formatFcfa = (amount: string | number): string =>
  `${Number(amount).toLocaleString('fr-FR')} FCFA`;

type Tab = 'payouts' | 'accounts' | 'reconciliation';

/** Appelle l'API ; un code expiré rouvre la demande de code. */
export type Guarded = <T>(action: () => Promise<T>) => Promise<T>;

export function AdminFinancesPage(): React.JSX.Element {
  const { ready } = useRequireSession();
  const [tab, setTab] = useState<Tab>('payouts');
  const [access, setAccess] = useState<'locked' | 'expired' | 'open'>('locked');

  useEffect(() => () => setFinanceCode(null), []);

  const guarded = useCallback<Guarded>(async (action) => {
    try {
      return await action();
    } catch (err) {
      if (isCodeRequired(err)) {
        setFinanceCode(null);
        setAccess('expired');
      }
      throw err;
    }
  }, []);

  return (
    <section className="space-y-6">
      <DashboardPageHeader
        title="Versements et relevés"
        description="Ce que la plateforme doit aux propriétaires, et ce que disent les opérateurs."
      />
      {!ready ? (
        <PageState />
      ) : (
        <>
          <FilterTabs<Tab>
            ariaLabel="Rubriques d’argent"
            value={tab}
            onChange={setTab}
            items={[
              { id: 'payouts', label: 'Reversements' },
              { id: 'accounts', label: 'Comptes à vérifier' },
              { id: 'reconciliation', label: 'Relevés opérateurs' },
            ]}
          />
          {access !== 'open' ? (
            <TotpGate
              expired={access === 'expired'}
              onUnlock={() => setAccess('open')}
            />
          ) : tab === 'payouts' ? (
            <PayoutsPanel guarded={guarded} />
          ) : tab === 'accounts' ? (
            <AccountsPanel guarded={guarded} />
          ) : (
            <ReconciliationPanel guarded={guarded} />
          )}
        </>
      )}
    </section>
  );
}

type Message = { tone: 'success' | 'danger'; text: string } | null;

function PayoutsPanel({ guarded }: { guarded: Guarded }): React.JSX.Element {
  const [status, setStatus] = useState('PENDING');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<AdminPayout[] | null>(null);
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Message>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRows(null);
    try {
      const result = await guarded(() =>
        listPayouts({ status, page, pageSize: PAGE_SIZE }),
      );
      setRows(result.data);
      setTotalPages(result.meta.totalPages);
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger les reversements.',
      );
    }
  }, [guarded, page, status]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  async function run(
    row: AdminPayout,
    action: () => Promise<string>,
  ): Promise<void> {
    setBusy(row.id);
    setNotice(null);
    try {
      const text = await guarded(action);
      setNotice({ tone: 'success', text });
      await load();
    } catch (err) {
      setNotice({
        tone: 'danger',
        text: err instanceof ApiError ? err.message : 'Rien n’a changé.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function confirm(row: AdminPayout): Promise<void> {
    const reference = await appDialog.prompt({
      title: `${formatFcfa(row.amount)} virés à ${row.organizationName} ?`,
      message: `À confirmer seulement quand l’argent est parti vers ${row.destination ?? 'son compte'}. Le propriétaire sera prévenu.`,
      label: 'Référence du virement',
      required: true,
      confirmLabel: 'Confirmer le versement',
    });
    if (!reference?.trim()) return;
    await run(row, async () => {
      await confirmPayout(row.id, reference.trim());
      return `${formatFcfa(row.amount)} versés à ${row.organizationName}.`;
    });
  }

  async function fail(row: AdminPayout): Promise<void> {
    const reason = await appDialog.prompt({
      title: 'Virement impossible ?',
      message:
        'Le propriétaire sera prévenu et la somme reviendra à son solde.',
      label: 'Motif',
      required: true,
      multiline: true,
      confirmLabel: 'Marquer comme échoué',
      variant: 'danger',
    });
    if (!reason?.trim()) return;
    await run(row, async () => {
      await failPayout(row.id, reason.trim());
      return `Le reversement de ${row.organizationName} est marqué comme échoué.`;
    });
  }

  return (
    <div className="space-y-4">
      <div className="max-w-56">
        <Select
          aria-label="Statut des reversements"
          value={status}
          onChange={(event) => {
            setPage(1);
            setStatus(event.target.value);
          }}
        >
          <option value="PENDING">À virer</option>
          <option value="FAILED">Échoués</option>
          <option value="PAID">Versés</option>
          <option value="">Tous</option>
        </Select>
      </div>
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      {error || !rows ? (
        <PageState error={error} onRetry={() => void load()} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={
            status === 'PENDING'
              ? 'Aucun virement à faire'
              : 'Aucun reversement ici'
          }
          description="Les demandes des propriétaires et les reversements du 10 du mois arrivent dans cette liste."
        />
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-table">
          {rows.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4 sm:px-5"
            >
              <div className="min-w-56 flex-1">
                <p className="font-semibold text-active">
                  {row.organizationName}
                </p>
                <p className="mt-1 text-sm text-muted">
                  {row.account?.type === 'BANK'
                    ? `Banque ${row.account.bankName ?? ''}`
                    : 'Mobile Money'}{' '}
                  <span className="select-all font-semibold text-active">
                    {row.destination}
                  </span>
                  , au nom de {row.account?.holderName}
                </p>
                <p className="mt-1 text-sm text-muted">
                  Demandé le {DATE.format(new Date(row.createdAt))}
                  {row.paidAt
                    ? `, versé le ${DATE.format(new Date(row.paidAt))}`
                    : ''}
                  {row.providerRef ? `, référence ${row.providerRef}` : ''}
                </p>
                {row.failureReason ? (
                  <p className="mt-1 text-sm text-danger">
                    {row.failureReason}
                  </p>
                ) : null}
              </div>
              <div className="text-right">
                <p className="text-lg font-bold text-active">
                  {formatFcfa(row.amount)}
                </p>
                <StatusBadge
                  label={payoutStatusLabel(row.status)}
                  tone={payoutStatusTone(row.status)}
                />
              </div>
              {row.status === 'PENDING' || row.status === 'PROCESSING' ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    loading={busy === row.id}
                    disabled={busy !== null}
                    onClick={() => void confirm(row)}
                  >
                    Virement effectué
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-danger"
                    disabled={busy !== null}
                    onClick={() => void fail(row)}
                  >
                    Impossible
                  </Button>
                </div>
              ) : row.status === 'FAILED' ? (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={busy === row.id}
                  disabled={busy !== null}
                  onClick={() =>
                    void run(row, async () => {
                      const next = await retryPayout(row.id);
                      return next.status === 'PAID'
                        ? `${formatFcfa(row.amount)} versés à ${row.organizationName}.`
                        : `Le reversement de ${row.organizationName} est de nouveau à virer.`;
                    })
                  }
                >
                  Relancer
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {totalPages > 1 ? (
        <div className="flex items-center justify-end gap-3 text-sm text-muted">
          <Button
            size="sm"
            variant="secondary"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Précédent
          </Button>
          Page {page} sur {totalPages}
          <Button
            size="sm"
            variant="secondary"
            disabled={page >= totalPages}
            onClick={() => setPage(page + 1)}
          >
            Suivant
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function AccountsPanel({ guarded }: { guarded: Guarded }): React.JSX.Element {
  const [rows, setRows] = useState<AccountToVerify[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Message>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await guarded(listAccountsToVerify));
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger les comptes.',
      );
    }
  }, [guarded]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  async function verify(row: AccountToVerify): Promise<void> {
    const ok = await appDialog.confirm({
      title: 'Ce compte est bien à lui ?',
      message: `${row.phone ?? row.accountNumber}, au nom de ${row.holderName}. Les prochains reversements de ${row.organizationName} pourront y partir.`,
      confirmLabel: 'Valider le compte',
    });
    if (!ok) return;
    setBusy(row.id);
    setNotice(null);
    try {
      await guarded(() => verifyAccount(row.id));
      setNotice({
        tone: 'success',
        text: `Le compte de ${row.organizationName} est validé.`,
      });
      await load();
    } catch (err) {
      setNotice({
        tone: 'danger',
        text:
          err instanceof ApiError
            ? err.message
            : 'Le compte n’a pas été validé.',
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      {error || !rows ? (
        <PageState error={error} onRetry={() => void load()} />
      ) : rows.length === 0 ? (
        <EmptyState
          title="Aucun compte à vérifier"
          description="Un compte ajouté par un propriétaire arrive ici avant son premier reversement."
        />
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-table">
          {rows.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4 sm:px-5"
            >
              <div className="min-w-56 flex-1">
                <p className="font-semibold text-active">
                  {row.organizationName}
                </p>
                <p className="mt-1 text-sm text-muted">
                  {row.type === 'BANK'
                    ? `Banque ${row.bankName ?? ''}`
                    : 'Mobile Money'}{' '}
                  <span className="select-all font-semibold text-active">
                    {row.phone ?? row.accountNumber}
                  </span>
                  , au nom de {row.holderName}. Ajouté le{' '}
                  {DATE.format(new Date(row.createdAt))}.
                </p>
              </div>
              <Button
                size="sm"
                loading={busy === row.id}
                disabled={busy !== null}
                onClick={() => void verify(row)}
              >
                Valider le compte
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
