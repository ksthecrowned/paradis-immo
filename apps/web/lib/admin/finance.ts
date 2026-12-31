import { ApiError, apiFetch, apiFetchPaginated } from '@/lib/api';
import type { PaginatedResult } from '@/lib/http/types';
import type { PayoutAccount, PublicPayout } from '@/lib/owner/payouts';

/**
 * Les routes finance exigent un code à 6 chiffres frais. Il reste en mémoire,
 * le temps de sa validité : jamais dans le stockage du navigateur.
 */
let code: string | null = null;

export function setFinanceCode(next: string | null): void {
  code = next;
}

const withCode = (): { headers: Record<string, string> } => ({
  headers: code ? { 'X-TOTP-Code': code } : {},
});

/** Le code manque ou n'est plus valable : il faut en demander un autre. */
export function isCodeRequired(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    (err.body as { code?: string } | null)?.code === 'TOTP_CODE_REQUIRED'
  );
}

// --------------------------------------------------------- second facteur

export async function isTotpEnabled(): Promise<boolean> {
  try {
    return (await apiFetch<{ enabled: boolean }>('/admin/security/totp'))
      .enabled;
  } catch (err) {
    // Pas encore de profil administrateur : rien n'est activé.
    if (err instanceof ApiError && err.status === 404) return false;
    throw err;
  }
}

export function startTotpSetup(): Promise<{ secret: string }> {
  return apiFetch('/admin/security/totp/setup', { method: 'POST', body: {} });
}

export function confirmTotpSetup(value: string): Promise<unknown> {
  return apiFetch('/admin/security/totp/setup', {
    method: 'PATCH',
    body: { code: value },
  });
}

export function checkTotp(value: string): Promise<unknown> {
  return apiFetch('/admin/security/totp/verify', {
    method: 'POST',
    body: { code: value },
  });
}

// ------------------------------------------------------------ reversements

export type AdminPayout = PublicPayout & {
  organizationName: string;
  /** Numéro complet à saisir pour virer. */
  destination: string | null;
};

export function listPayouts(query: {
  status?: string;
  page: number;
  pageSize: number;
}): Promise<PaginatedResult<AdminPayout>> {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
    ...(query.status ? { status: query.status } : {}),
  });
  return apiFetchPaginated<AdminPayout>(`/admin/payouts?${params}`, withCode());
}

export function confirmPayout(
  id: string,
  reference: string,
): Promise<PublicPayout> {
  return apiFetch(`/admin/payouts/${id}/confirm`, {
    method: 'POST',
    body: { reference },
    ...withCode(),
  });
}

export function failPayout(id: string, reason: string): Promise<PublicPayout> {
  return apiFetch(`/admin/payouts/${id}/fail`, {
    method: 'POST',
    body: { reason },
    ...withCode(),
  });
}

export function retryPayout(id: string): Promise<PublicPayout> {
  return apiFetch(`/admin/payouts/${id}/retry`, {
    method: 'POST',
    body: {},
    ...withCode(),
  });
}

export type AccountToVerify = PayoutAccount & { organizationName: string };

export function listAccountsToVerify(): Promise<AccountToVerify[]> {
  return apiFetch('/admin/payouts/accounts', withCode());
}

export function verifyAccount(id: string): Promise<PayoutAccount> {
  return apiFetch(`/admin/payouts/accounts/${id}/verify`, {
    method: 'POST',
    body: {},
    ...withCode(),
  });
}

// ----------------------------------------------------------- rapprochement

export type GapKind =
  'MISSING_IN_DB' | 'MISSING_AT_PROVIDER' | 'AMOUNT_MISMATCH' | 'NOT_VALIDATED';

export interface ReconciliationRun {
  id: string;
  provider: string;
  periodStart: string;
  periodEnd: string;
  summary: { rows?: number; matched?: number };
  createdAt: string;
}

export type RunListItem = ReconciliationRun & { open: number };

export interface RunDetail extends ReconciliationRun {
  lines: Array<{
    id: string;
    providerRef: string | null;
    paymentId: string | null;
    kind: GapKind;
    amountProvider: string | null;
    amountDb: string | null;
    resolved: boolean;
  }>;
}

export function listRuns(): Promise<RunListItem[]> {
  return apiFetch('/admin/reconciliation', withCode());
}

export function getRun(id: string): Promise<RunDetail> {
  return apiFetch(`/admin/reconciliation/${id}`, withCode());
}

export function importStatement(input: {
  provider: 'AIRTEL' | 'MOMO';
  csv: string;
  periodStart: string;
  periodEnd: string;
}): Promise<RunDetail> {
  return apiFetch('/admin/reconciliation', {
    method: 'POST',
    body: input,
    ...withCode(),
  });
}

export function resolveGap(id: string, resolved: boolean): Promise<unknown> {
  return apiFetch(`/admin/reconciliation/lines/${id}`, {
    method: 'PATCH',
    body: { resolved },
    ...withCode(),
  });
}

export const GAP_LABELS: Record<GapKind, { title: string; help: string }> = {
  NOT_VALIDATED: {
    title: 'Encaissé, mais pas validé chez nous',
    help: 'L’opérateur a reçu l’argent. Le client attend la validation de son paiement.',
  },
  MISSING_IN_DB: {
    title: 'Inconnu chez nous',
    help: 'L’opérateur liste cette opération, aucun paiement ne porte cette référence.',
  },
  AMOUNT_MISMATCH: {
    title: 'Montants différents',
    help: 'La référence est la même, pas la somme.',
  },
  MISSING_AT_PROVIDER: {
    title: 'Absent du relevé',
    help: 'Le paiement est validé chez nous, l’opérateur ne le liste pas.',
  },
};
