import { apiFetch } from '@/lib/api';

export interface AgencyReview {
  id: string;
  organizationId: string;
  organizationName?: string;
  authorName: string;
  propertyTitle: string | null;
  sourceType: 'LEASE' | 'BOOKING' | 'SALE' | 'VISIT' | null;
  body: string;
  rating: number;
  status: 'PUBLISHED' | 'REPORTED' | 'FLAGGED' | 'HIDDEN';
  reply: string | null;
  repliedAt: string | null;
  createdAt: string;
}

export function listAgencyReviews(orgId: string): Promise<AgencyReview[]> {
  return apiFetch<AgencyReview[]>(
    `/organizations/${encodeURIComponent(orgId)}/reviews/all`,
  );
}

export function replyToReview(
  id: string,
  reply: string,
): Promise<AgencyReview> {
  return apiFetch<AgencyReview>(`/reviews/${id}/reply`, {
    method: 'POST',
    body: { reply },
  });
}

export function reportReview(id: string): Promise<AgencyReview> {
  return apiFetch<AgencyReview>(`/reviews/${id}/flag`, {
    method: 'POST',
    body: {},
  });
}

export function listReviewsToModerate(): Promise<AgencyReview[]> {
  return apiFetch<AgencyReview[]>('/admin/reviews');
}

export function moderateReview(
  id: string,
  status: 'PUBLISHED' | 'HIDDEN',
): Promise<AgencyReview> {
  return apiFetch<AgencyReview>(`/admin/reviews/${id}/moderate`, {
    method: 'POST',
    body: { status },
  });
}

export function reviewSource(type: AgencyReview['sourceType']): string | null {
  return type
    ? { LEASE: 'Location', BOOKING: 'Séjour', SALE: 'Achat', VISIT: 'Visite' }[
        type
      ]
    : null;
}
