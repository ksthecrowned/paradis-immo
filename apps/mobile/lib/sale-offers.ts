import { apiFetch } from '@/lib/api';
import type { StatusTone } from '@/components/ui/StatusBadge';

export type OfferFinancing = 'CASH' | 'INSTALLMENTS' | 'BANK_LOAN';

export interface SaleOffer {
  id: string;
  propertyId: string;
  parentOfferId: string | null;
  authorSide: 'BUYER' | 'SELLER';
  price: string;
  currency: string;
  financing: OfferFinancing;
  depositAmount: string | null;
  installmentsCount: number | null;
  conditions: string | null;
  validUntil: string;
  status: string;
  decisionNote: string | null;
  createdAt: string;
  propertyTitle: string | null;
  mine: boolean;
  canDecide: boolean;
}

export interface OfferInput {
  price: number;
  financing: OfferFinancing;
  depositAmount?: number;
  installmentsCount?: number;
  conditions?: string;
}

export const FINANCING_OPTIONS: Array<{ key: OfferFinancing; label: string }> = [
  { key: 'CASH', label: 'Comptant' },
  { key: 'INSTALLMENTS', label: 'En plusieurs fois' },
  { key: 'BANK_LOAN', label: 'Crédit bancaire' },
];

export function financingLabel(financing: string): string {
  return FINANCING_OPTIONS.find((o) => o.key === financing)?.label ?? financing;
}

export async function createOffer(
  propertyId: string,
  input: OfferInput,
): Promise<SaleOffer> {
  return apiFetch<SaleOffer>(`/properties/${propertyId}/offers`, {
    method: 'POST',
    body: input,
  });
}

export async function counterOffer(
  offerId: string,
  input: OfferInput,
): Promise<SaleOffer> {
  return apiFetch<SaleOffer>(`/sales/offers/${offerId}/counter`, {
    method: 'POST',
    body: input,
  });
}

export async function listMyOffers(): Promise<SaleOffer[]> {
  return apiFetch<SaleOffer[]>('/sales/offers/mine');
}

/** Toute la négociation, de la première proposition à la dernière. */
export async function getOfferThread(offerId: string): Promise<SaleOffer[]> {
  return apiFetch<SaleOffer[]>(`/sales/offers/${offerId}/thread`);
}

export async function answerOffer(
  offerId: string,
  action: 'accept' | 'reject' | 'withdraw',
): Promise<SaleOffer> {
  return apiFetch<SaleOffer>(`/sales/offers/${offerId}/${action}`, {
    method: 'POST',
    body: {},
  });
}

export function isOpenOffer(offer: Pick<SaleOffer, 'status'>): boolean {
  return offer.status === 'SUBMITTED' || offer.status === 'FORWARDED';
}

/** Une ligne par bien : la proposition la plus récente résume l'échange. */
export function latestByProperty(offers: SaleOffer[]): SaleOffer[] {
  const latest = new Map<string, SaleOffer>();
  for (const offer of offers) {
    const known = latest.get(offer.propertyId);
    if (!known || offer.createdAt > known.createdAt) {
      latest.set(offer.propertyId, offer);
    }
  }
  return [...latest.values()].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
}

export function offerStatus(offer: SaleOffer): { label: string; tone: StatusTone } {
  if (isOpenOffer(offer)) {
    if (offer.canDecide) return { label: 'À vous de répondre', tone: 'warning' };
    return offer.status === 'FORWARDED'
      ? { label: 'Chez le propriétaire', tone: 'neutral' }
      : { label: 'En attente de réponse', tone: 'neutral' };
  }
  const map: Record<string, { label: string; tone: StatusTone }> = {
    ACCEPTED: { label: 'Acceptée', tone: 'success' },
    REJECTED: { label: 'Refusée', tone: 'danger' },
    COUNTERED: { label: 'Remplacée', tone: 'neutral' },
    EXPIRED: { label: 'Expirée', tone: 'neutral' },
    WITHDRAWN: { label: 'Retirée', tone: 'neutral' },
  };
  return map[offer.status] ?? { label: offer.status, tone: 'neutral' };
}
