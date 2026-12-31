export interface PublicLease {
  id: string;
  propertyId: string;
  tenantId: string;
  startDate: string;
  endDate: string;
  monthlyRent: string;
  deposit: string;
  currency: string;
  status: string;
  createdAt: string;
  dueDay?: number;
  chargesAmount?: string;
  noticeMonthsTenant?: number;
  tenantSignedAt?: string | null;
  landlordSignedAt?: string | null;
  terminationInitiator?: string | null;
  terminationEffectiveAt?: string | null;
  terminationReason?: string | null;
}

export interface PublicRentScheduleEntry {
  id: string;
  leaseId: string;
  dueDate: string;
  amount: string;
  amountPaid?: string;
  currency: string;
  kind?: string;
  status: string;
}

/** Bail en cours, congé donné ou non : le loyer reste dû jusqu'au départ. */
export function isCurrentLease(lease: { status: string }): boolean {
  return lease.status === 'ACTIVE' || lease.status === 'TERMINATING';
}

/** UI-facing rent line (API schedule + display fields). */
export type RentLineView = {
  id: string;
  leaseId: string;
  label: string;
  dueDate: string;
  /** Reste à payer, ou montant de la ligne une fois réglée. */
  amount: number;
  /** Loyer, dépôt de garantie, pénalité… */
  kind: string;
  status: string;
  currency: string;
};

export function rentLineLabelFromDue(dueDate: string): string {
  const day = dueDate.slice(0, 10);
  const [y, m] = day.split('-').map(Number);
  const date = new Date(y!, m! - 1, 1);
  const raw = new Intl.DateTimeFormat('fr-FR', {
    month: 'long',
    year: 'numeric',
  }).format(date);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

const LINE_LABELS: Record<string, string> = {
  DEPOSIT: 'Dépôt de garantie',
  LATE_FEE: 'Pénalité de retard',
  CHARGES_ADJUSTMENT: 'Régularisation des charges',
};

export function mapScheduleEntry(
  entry: PublicRentScheduleEntry,
): RentLineView {
  return {
    id: entry.id,
    leaseId: entry.leaseId,
    label:
      LINE_LABELS[entry.kind ?? ''] ?? rentLineLabelFromDue(entry.dueDate),
    dueDate: entry.dueDate.slice(0, 10),
    amount:
      entry.status === 'PAID'
        ? Number(entry.amount)
        : Math.max(0, Number(entry.amount) - Number(entry.amountPaid ?? 0)),
    kind: entry.kind ?? 'RENT',
    status: entry.status,
    currency: entry.currency,
  };
}

/** Next payable line: OVERDUE first, then earliest PENDING. */
export function nextPendingDue(
  schedule: RentLineView[],
): RentLineView | undefined {
  const open = schedule.filter((l) => canPayRentLine(l.status));
  if (open.length === 0) return undefined;
  return [...open].sort((a, b) => {
    if (a.status === 'OVERDUE' && b.status !== 'OVERDUE') return -1;
    if (b.status === 'OVERDUE' && a.status !== 'OVERDUE') return 1;
    return a.dueDate.localeCompare(b.dueDate);
  })[0];
}

export function canPayRentLine(status: string): boolean {
  return ['PENDING', 'OVERDUE', 'PARTIAL'].includes(status);
}

export function leaseStatusLabel(status: string): string {
  const map: Record<string, string> = {
    DRAFT: 'Brouillon',
    PENDING_SIGNATURE: 'À signer',
    ACTIVE: 'Actif',
    TERMINATING: 'Congé en cours',
    TERMINATED: 'Terminé',
    CANCELLED: 'Annulé',
  };
  return map[status] ?? status;
}

export function leaseStatusTone(
  status: string,
): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'ACTIVE') return 'success';
  if (['DRAFT', 'PENDING_SIGNATURE', 'TERMINATING'].includes(status)) {
    return 'warning';
  }
  if (status === 'CANCELLED') return 'danger';
  return 'neutral';
}

export function rentScheduleStatusLabel(status: string): string {
  const map: Record<string, string> = {
    PENDING: 'À payer',
    PAID: 'Payé',
    OVERDUE: 'En retard',
    PARTIAL: 'Payé en partie',
    CANCELLED: 'Annulé',
    WAIVED: 'Offert',
  };
  return map[status] ?? status;
}

export function rentScheduleStatusTone(
  status: string,
): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'PAID') return 'success';
  if (status === 'OVERDUE') return 'danger';
  if (status === 'PENDING' || status === 'PARTIAL') return 'warning';
  return 'neutral';
}
