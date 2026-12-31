'use client';

import {
  DashboardPageHeader,
  EmptyState,
  Notice,
  PageState,
  StatusBadge,
} from '@/components/dashboard';
import { Button } from '@/components/primitives';
import { ReviewBody } from '@/components/reviews/review-body';
import { useRequireSession } from '@/hooks/use-require-session';
import { ApiError } from '@/lib/api';
import {
  listReviewsToModerate,
  moderateReview,
  type AgencyReview,
} from '@/lib/reviews';
import { useCallback, useEffect, useState } from 'react';

export function AdminReviewsPage(): React.JSX.Element {
  const { ready } = useRequireSession();
  const [rows, setRows] = useState<AgencyReview[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    tone: 'success' | 'danger';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await listReviewsToModerate());
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger les avis.',
      );
    }
  }, []);

  useEffect(() => {
    if (ready) void Promise.resolve().then(load);
  }, [load, ready]);

  async function decide(
    review: AgencyReview,
    status: 'PUBLISHED' | 'HIDDEN',
  ): Promise<void> {
    setBusy(review.id);
    setNotice(null);
    try {
      await moderateReview(review.id, status);
      setRows((current) => current?.filter((r) => r.id !== review.id) ?? null);
      setNotice({
        tone: 'success',
        text:
          status === 'PUBLISHED'
            ? `L’avis de ${review.authorName} est public.`
            : `L’avis de ${review.authorName} est masqué.`,
      });
    } catch (err) {
      setNotice({
        tone: 'danger',
        text:
          err instanceof ApiError
            ? err.message
            : 'La décision n’a pas été enregistrée.',
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="space-y-6">
      <DashboardPageHeader
        title="Avis à modérer"
        description="Masquez une injure ou une fausse information. Une mauvaise note honnête reste publique."
      />
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      {error ? (
        <PageState error={error} onRetry={() => void load()} />
      ) : !rows ? (
        <PageState />
      ) : rows.length === 0 ? (
        <EmptyState
          title="Aucun avis à modérer"
          description="Les avis signalés par une agence ou retenus par le filtre arrivent ici."
        />
      ) : (
        <ul className="space-y-4">
          {rows.map((review) => (
            <li
              key={review.id}
              className="space-y-4 rounded-2xl border border-border bg-card p-5"
            >
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
                <StatusBadge
                  label={
                    review.status === 'REPORTED'
                      ? 'Signalé par l’agence'
                      : 'Retenu par le filtre'
                  }
                  tone="warning"
                />
                {review.organizationName}.{' '}
                {review.status === 'REPORTED'
                  ? 'Public en attendant votre décision.'
                  : 'Pas encore public.'}
              </div>
              <ReviewBody review={review} />
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={busy !== null}
                  onClick={() => void decide(review, 'PUBLISHED')}
                >
                  {review.status === 'REPORTED' ? 'Laisser public' : 'Publier'}
                </Button>
                <Button
                  variant="secondary"
                  className="text-danger"
                  disabled={busy !== null}
                  onClick={() => void decide(review, 'HIDDEN')}
                >
                  Masquer
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
