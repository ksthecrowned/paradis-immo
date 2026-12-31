import { apiFetch } from '@/lib/api';

type StatusTone = 'success' | 'warning' | 'danger' | 'neutral';

export type OfferFinancing = 'CASH' | 'INSTALLMENTS' | 'BANK_LOAN';

export interface SaleOffer {
  id: string;
  propertyId: string;
  buyerId: string;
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
  buyerName: string | null;
  mine: boolean;
  canDecide: boolean;
  ownerDecisionRequired: boolean;
}

export async function listManagedOffers(): Promise<SaleOffer[]> {
  return apiFetch<SaleOffer[]>('/sales/offers/managed');
}

export async function getOfferThread(id: string): Promise<SaleOffer[]> {
  return apiFetch<SaleOffer[]>(`/sales/offers/${id}/thread`);
}

export async function answerOffer(
  id: string,
  action: 'accept' | 'reject' | 'withdraw' | 'forward',
  note?: string,
): Promise<SaleOffer> {
  return apiFetch<SaleOffer>(`/sales/offers/${id}/${action}`, {
    method: 'POST',
    body: note ? { note } : {},
  });
}

export async function counterOffer(
  id: string,
  input: {
    price: number;
    financing: OfferFinancing;
    depositAmount?: number;
    installmentsCount?: number;
    conditions?: string;
  },
): Promise<SaleOffer> {
  return apiFetch<SaleOffer>(`/sales/offers/${id}/counter`, {
    method: 'POST',
    body: input,
  });
}

export async function createAgreementFromOffer(
  id: string,
): Promise<{ saleAgreementId: string }> {
  return apiFetch<{ saleAgreementId: string }>(
    `/sales/offers/${id}/agreement`,
    { method: 'POST', body: {} },
  );
}

const FINANCING: Record<OfferFinancing, string> = {
  CASH: 'Comptant',
  INSTALLMENTS: 'En plusieurs fois',
  BANK_LOAN: 'Crédit bancaire',
};

export function financingLabel(value: OfferFinancing): string {
  return FINANCING[value] ?? value;
}

export function isOpenOffer(offer: Pick<SaleOffer, 'status'>): boolean {
  return offer.status === 'SUBMITTED' || offer.status === 'FORWARDED';
}

/** Une ligne par acheteur et par bien : la dernière proposition. */
export function latestOffers(offers: SaleOffer[]): SaleOffer[] {
  const latest = new Map<string, SaleOffer>();
  for (const offer of offers) {
    const key = `${offer.propertyId}:${offer.buyerId}`;
    const known = latest.get(key);
    if (!known || offer.createdAt > known.createdAt) latest.set(key, offer);
  }
  return [...latest.values()].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
}

export function offerStatus(offer: SaleOffer): {
  label: string;
  tone: StatusTone;
} {
  if (isOpenOffer(offer)) {
    if (offer.authorSide === 'SELLER') {
      return { label: 'Attend l’acheteur', tone: 'neutral' };
    }
    return offer.status === 'FORWARDED' && offer.ownerDecisionRequired
      ? { label: 'Chez le propriétaire', tone: 'neutral' }
      : { label: 'À répondre', tone: 'warning' };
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

export function formatOfferAmount(amount: string | number): string {
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Number(amount))} FCFA`;
}
