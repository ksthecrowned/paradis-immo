import { apiFetch } from '@/lib/api';
import type { StatusTone } from '@/components/ui/StatusBadge';
import type { PublicLease } from '@/lib/leases';

// ---------------------------------------------------------------- signature

/** Sans code : l'API envoie un code sur WhatsApp. Avec : elle signe. */
export async function signLease(
  leaseId: string,
  otpCode?: string,
): Promise<PublicLease> {
  return apiFetch<PublicLease>(`/leases/${leaseId}/sign`, {
    method: 'POST',
    body: otpCode ? { otpCode } : {},
  });
}

// -------------------------------------------------------------------- congé

export async function giveNotice(
  leaseId: string,
  input: { requestedEndDate: string; reason?: string },
): Promise<PublicLease> {
  return apiFetch<PublicLease>(`/leases/${leaseId}/termination`, {
    method: 'POST',
    body: { initiator: 'TENANT', ...input },
  });
}

export async function withdrawNotice(leaseId: string): Promise<PublicLease> {
  return apiFetch<PublicLease>(`/leases/${leaseId}/termination`, {
    method: 'DELETE',
    body: {},
  });
}

// --------------------------------------------------------- dépôt de garantie

export interface DepositDeduction {
  id: string;
  label: string;
  amount: string;
  status: string;
  tenantComment: string | null;
  contestableUntil: string;
  contestable: boolean;
}

export interface DepositSummary {
  leaseStatus: string;
  depositAmount: string;
  heldAmount: string;
  deductions: DepositDeduction[];
  deductedTotal: string;
  settlement: {
    refundAmount: string;
    settledAt: string | null;
  } | null;
  refundDeadline: string | null;
}

export async function getDeposit(leaseId: string): Promise<DepositSummary> {
  return apiFetch<DepositSummary>(`/leases/${leaseId}/deposit`);
}

export async function answerDeduction(
  id: string,
  input:
    { status: 'ACCEPTED' } | { status: 'CONTESTED'; tenantComment: string },
): Promise<DepositDeduction> {
  return apiFetch<DepositDeduction>(`/deposit-deductions/${id}`, {
    method: 'PATCH',
    body: input,
  });
}

export function deductionStatus(deduction: DepositDeduction): {
  label: string;
  tone: StatusTone;
} {
  if (deduction.status === 'ACCEPTED') {
    return { label: 'Retenue', tone: 'neutral' };
  }
  if (deduction.status === 'CONTESTED') {
    return { label: 'Contestée', tone: 'warning' };
  }
  return deduction.contestable
    ? { label: 'À vous de répondre', tone: 'warning' }
    : { label: 'En attente de l’agence', tone: 'neutral' };
}

// ---------------------------------------------------------- états des lieux

export interface Inspection {
  id: string;
  leaseId: string;
  type: 'CHECK_IN' | 'CHECK_OUT';
  performedAt: string;
  meters: { water?: string; electricity?: string } | null;
  keys: Array<{ label: string; count: number }> | null;
  generalComment: string | null;
  managerSignedAt: string | null;
  tenantSignedAt: string | null;
  reservesUntil: string | null;
  rooms: Array<{
    id: string;
    name: string;
    items: Array<{
      id: string;
      label: string;
      condition: string;
      comment: string | null;
      photoUrls: string[];
    }>;
  }>;
  reserves: Array<{ id: string; text: string; createdAt: string }>;
}

export async function listInspections(leaseId: string): Promise<Inspection[]> {
  return apiFetch<Inspection[]>(`/leases/${leaseId}/inspections`);
}

export async function getInspection(id: string): Promise<Inspection> {
  return apiFetch<Inspection>(`/inspections/${id}`);
}

export async function signInspection(id: string): Promise<Inspection> {
  return apiFetch<Inspection>(`/inspections/${id}/sign`, {
    method: 'POST',
    body: { asTenant: true },
  });
}

export async function addReserve(
  id: string,
  text: string,
): Promise<Inspection> {
  return apiFetch<Inspection>(`/inspections/${id}/reserves`, {
    method: 'POST',
    body: { text },
  });
}

export function inspectionTitle(type: Inspection['type']): string {
  return type === 'CHECK_IN'
    ? 'État des lieux d’entrée'
    : 'État des lieux de sortie';
}

export function conditionBadge(condition: string): {
  label: string;
  tone: StatusTone;
} {
  const map: Record<string, { label: string; tone: StatusTone }> = {
    NEW: { label: 'Neuf', tone: 'success' },
    GOOD: { label: 'Bon', tone: 'success' },
    WORN: { label: 'Usé', tone: 'neutral' },
    DAMAGED: { label: 'Dégradé', tone: 'danger' },
    MISSING: { label: 'Manquant', tone: 'danger' },
  };
  return map[condition] ?? { label: condition, tone: 'neutral' };
}

// ------------------------------------------------------------- contestations

export interface PaymentDispute {
  id: string;
  paymentId: string;
  reason: string;
  description: string;
  status: string;
  resolution: string | null;
  createdAt: string;
}

export const DISPUTE_REASONS: Array<{ key: string; label: string }> = [
  { key: 'NOT_CREDITED', label: 'Payé mais pas pris en compte' },
  { key: 'DUPLICATE', label: 'Débité deux fois' },
  { key: 'WRONG_AMOUNT', label: 'Mauvais montant' },
  { key: 'OTHER', label: 'Autre problème' },
];

export async function listMyDisputes(): Promise<PaymentDispute[]> {
  return apiFetch<PaymentDispute[]>('/disputes/mine');
}

export async function openDispute(
  paymentId: string,
  input: { reason: string; description: string },
): Promise<PaymentDispute> {
  return apiFetch<PaymentDispute>(`/payments/${paymentId}/disputes`, {
    method: 'POST',
    body: input,
  });
}

export function disputeStatus(status: string): {
  label: string;
  tone: StatusTone;
} {
  if (status === 'RESOLVED_ACCEPTED') {
    return { label: 'Acceptée', tone: 'success' };
  }
  if (status === 'RESOLVED_REJECTED') {
    return { label: 'Non retenue', tone: 'danger' };
  }
  return { label: 'En cours d’examen', tone: 'warning' };
}

// --------------------------------------------------------------------- avis

export type ReviewSource = 'LEASE' | 'BOOKING' | 'VISIT';

export async function postAgencyReview(
  organizationId: string,
  input: {
    sourceType: ReviewSource;
    sourceId: string;
    rating: number;
    comment: string;
  },
): Promise<void> {
  await apiFetch(`/organizations/${organizationId}/reviews`, {
    method: 'POST',
    body: input,
  });
}
