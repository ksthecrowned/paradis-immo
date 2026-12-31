import { apiFetch, apiFetchPaginated } from '@/lib/api';
import type { PaginatedResult } from '@/lib/http/types';

export interface PublicPaymentAllocation {
  id: string;
  type: string;
  refId: string;
  amount: string;
  rentScheduleId: string | null;
}

export interface PublicPayment {
  id: string;
  userId: string;
  amount: string;
  currency: string;
  method: string;
  provider: string | null;
  status: string;
  reference: string;
  idempotencyKey: string;
  validatedBy: string | null;
  validatedAt: string | null;
  allocations?: PublicPaymentAllocation[];
  createdAt: string;
  updatedAt?: string;
  propertyId?: string;
  payerPhone?: string;
  bookingId?: string;
  expiresAt?: string;
  failureReason?: string;
  refundedAmount?: string;
  /** Argent rendu au locataire : jamais une recette. */
  isDepositRefund?: boolean;
  providerRef?: string;
}

export interface PublicPaymentReceipt {
  id: string;
  paymentId: string;
  number: string;
  url: string;
  createdAt: string;
}

export type ManagedPaymentsQuery = {
  page?: number;
  pageSize?: number;
  status?: string;
  method?: string;
  propertyId?: string;
  /** ISO date (inclusive lower bound on createdAt). */
  from?: string;
  /** ISO date (inclusive upper bound on createdAt). */
  to?: string;
};

export async function listManagedPayments(
  query: ManagedPaymentsQuery = {},
): Promise<PaginatedResult<PublicPayment>> {
  const params = new URLSearchParams();
  if (query.status) params.set('status', query.status);
  if (query.method) params.set('method', query.method);
  if (query.propertyId) params.set('propertyId', query.propertyId);
  if (query.from) params.set('from', query.from);
  if (query.to) params.set('to', query.to);
  if (query.page) params.set('page', String(query.page));
  if (query.pageSize) params.set('pageSize', String(query.pageSize));
  const qs = params.toString();
  return apiFetchPaginated<PublicPayment>(
    `/payments/managed${qs ? `?${qs}` : ''}`,
  );
}

/** Question posée avant de valider : encaisser et rendre sont deux gestes. */
export function validationQuestion(
  payment: { isDepositRefund?: boolean },
  amount: string,
): string {
  return payment.isDepositRefund
    ? `Confirmer que ${amount} ont été rendus au locataire ?`
    : `Valider le paiement de ${amount} ?`;
}

export async function getPayment(id: string): Promise<PublicPayment> {
  return apiFetch<PublicPayment>(`/payments/${id}`);
}

export async function validatePayment(
  id: string,
  allocations: Array<{
    type: 'RENT_SCHEDULE' | 'BOOKING' | 'VISIT_BOOKING' | 'SALE_INSTALLMENT';
    refId: string;
    amount: string | number;
    rentScheduleId?: string;
  }> = [],
): Promise<PublicPayment> {
  return apiFetch<PublicPayment>(`/payments/${id}/validate`, {
    method: 'POST',
    body: { allocations },
  });
}

export type RecordCashPaymentInput = {
  rentScheduleId?: string;
  saleInstallmentId?: string;
  amount?: number;
  currency?: string;
  note?: string;
  idempotencyKey?: string;
};

export async function recordCashPayment(
  input: RecordCashPaymentInput,
): Promise<PublicPayment> {
  if (!input.rentScheduleId && !input.saleInstallmentId) {
    throw new Error('rentScheduleId or saleInstallmentId is required');
  }
  const targetKey = input.rentScheduleId
    ? `cash-rent-${input.rentScheduleId}`
    : `cash-sale-${input.saleInstallmentId}`;
  return apiFetch<PublicPayment>('/payments/record-cash', {
    method: 'POST',
    body: {
      ...(input.rentScheduleId
        ? { rentScheduleId: input.rentScheduleId }
        : {}),
      ...(input.saleInstallmentId
        ? { saleInstallmentId: input.saleInstallmentId }
        : {}),
      ...(input.amount != null ? { amount: input.amount } : {}),
      ...(input.currency ? { currency: input.currency } : {}),
      ...(input.note ? { note: input.note } : {}),
      idempotencyKey: input.idempotencyKey ?? `${targetKey}-${Date.now()}`,
    },
  });
}

export async function getPaymentReceipt(
  paymentId: string,
): Promise<PublicPaymentReceipt> {
  return apiFetch<PublicPaymentReceipt>(`/payments/${paymentId}/receipt`);
}

export function paymentStatusLabel(status: string): string {
  const map: Record<string, string> = {
    PENDING_VALIDATION: 'En attente validation',
    VALIDATED: 'Validé',
    PENDING: 'En attente',
    FAILED: 'Échoué',
    CANCELLED: 'Annulé',
    DISPUTED: 'En litige',
    REFUNDED: 'Remboursé',
    PARTIALLY_REFUNDED: 'Remboursé en partie',
    EXPIRED: 'Expiré',
    INITIATED: 'Initié',
  };
  return map[status] ?? status;
}

export function paymentStatusTone(
  status: string,
): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'VALIDATED') return 'success';
  if (
    [
      'PENDING_VALIDATION',
      'PENDING',
      'DISPUTED',
      'REFUNDED',
      'PARTIALLY_REFUNDED',
    ].includes(status)
  ) {
    return 'warning';
  }
  if (['FAILED', 'CANCELLED', 'EXPIRED'].includes(status)) return 'danger';
  return 'neutral';
}
