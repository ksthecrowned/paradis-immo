'use client';

import {
  DashboardPageHeader,
  EmptyState,
  Notice,
  PageState,
  StatusBadge,
} from '@/components/dashboard';
import { appDialog } from '@/components/dialogs/app-dialog';
import { Textarea } from '@/components/forms';
import { Button } from '@/components/primitives';
import { ReviewBody } from '@/components/reviews/review-body';
import { useMyAgency } from '@/hooks/use-my-agency';
import { useRequireSession } from '@/hooks/use-require-session';
import { ApiError } from '@/lib/api';
import {
  listAgencyReviews,
  replyToReview,
  reportReview,
  type AgencyReview,
} from '@/lib/reviews';
import { useCallback, useEffect, useState } from 'react';

const DATE = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' });

const STATUS: Partial<
  Record<
    AgencyReview['status'],
    { label: string; tone: 'warning' | 'danger'; text: string }
  >
> = {
  REPORTED: {
    label: 'Signalé',
    tone: 'warning',
    text: 'Paradis Immo examine cet avis. Il reste public en attendant.',
  },
  FLAGGED: {
    label: 'En vérification',
    tone: 'warning',
    text: 'Le filtre automatique l’a retenu. Le public ne le voit pas encore.',
  },
  HIDDEN: {
    label: 'Masqué',
    tone: 'danger',
    text: 'Paradis Immo a masqué cet avis. Il ne compte plus dans votre note.',
  },
};

export function AgencyReviewsPage(): React.JSX.Element {
  const { ready } = useRequireSession();
  const { agency, isManager, loading, error, reload } = useMyAgency(ready);
  const [rows, setRows] = useState<AgencyReview[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const orgId = isManager ? agency?.id : undefined;
  const load = useCallback(async () => {
    if (!orgId) return;
    try {
      setRows(await listAgencyReviews(orgId));
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger les avis.',
      );
    }
  }, [orgId]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const replace = (next: AgencyReview): void =>
    setRows(
      (current) => current?.map((r) => (r.id === next.id ? next : r)) ?? null,
    );

  async function report(review: AgencyReview): Promise<void> {
    const ok = await appDialog.confirm({
      title: 'Signaler cet avis ?',
      message:
        'Paradis Immo vérifiera s’il est injurieux ou faux. Une mauvaise note honnête reste en ligne.',
      confirmLabel: 'Signaler',
    });
    if (!ok) return;
    setProblem(null);
    try {
      replace(await reportReview(review.id));
    } catch (err) {
      setProblem(
        err instanceof ApiError ? err.message : 'L’avis n’a pas été signalé.',
      );
    }
  }

  const visible = (rows ?? []).filter(
    (r) => r.status === 'PUBLISHED' || r.status === 'REPORTED',
  );
  const average =
    visible.length > 0
      ? visible.reduce((sum, r) => sum + r.rating, 0) / visible.length
      : null;
  const waiting = visible.filter((r) => !r.reply).length;

  return (
    <section className="space-y-6">
      <DashboardPageHeader
        title="Avis"
        description={
          average === null
            ? undefined
            : `${average.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} sur 5, ${visible.length} avis public${visible.length > 1 ? 's' : ''}${waiting > 0 ? `, ${waiting} sans réponse` : ''}`
        }
      />
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      {error || loadError ? (
        <PageState
          error={error ?? loadError}
          onRetry={error ? reload : () => void load()}
        />
      ) : !loading && !isManager ? (
        <p className="text-muted">
          Les avis de l’agence sont réservés aux gérants.
        </p>
      ) : !rows ? (
        <PageState />
      ) : rows.length === 0 ? (
        <EmptyState
          title="Aucun avis pour le moment"
          description="Un client peut noter l’agence après une visite, un séjour, un achat ou pendant sa location."
        />
      ) : (
        <ul className="space-y-4">
          {rows.map((review) => {
            const status = STATUS[review.status];
            return (
              <li
                key={review.id}
                className="space-y-4 rounded-2xl border border-border bg-card p-5"
              >
                {status ? (
                  <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
                    <StatusBadge label={status.label} tone={status.tone} />
                    {status.text}
                  </div>
                ) : null}
                <ReviewBody review={review} />
                <Reply
                  review={review}
                  onSaved={replace}
                  onReport={() => void report(review)}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Reply({
  review,
  onSaved,
  onReport,
}: {
  review: AgencyReview;
  onSaved: (review: AgencyReview) => void;
  onReport: () => void;
}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function save(): Promise<void> {
    setBusy(true);
    setProblem(null);
    try {
      onSaved(await replyToReview(review.id, text.trim()));
      setOpen(false);
    } catch (err) {
      setProblem(
        err instanceof ApiError ? err.message : 'La réponse n’est pas partie.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (open) {
    return (
      <div className="space-y-3">
        <Textarea
          rows={3}
          autoFocus
          maxLength={1000}
          value={text}
          aria-label={`Réponse à ${review.authorName}`}
          placeholder="Votre réponse sera publique."
          onChange={(event) => setText(event.target.value)}
        />
        {problem ? (
          <p role="alert" className="text-sm text-danger">
            {problem}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button
            loading={busy}
            disabled={text.trim().length < 5}
            onClick={() => void save()}
          >
            Publier la réponse
          </Button>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Annuler
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {review.reply ? (
        <div className="rounded-xl bg-card-hover px-4 py-3">
          <p className="text-sm font-semibold text-active">
            Votre réponse
            {review.repliedAt
              ? `, le ${DATE.format(new Date(review.repliedAt))}`
              : ''}
          </p>
          <p className="mt-1 max-w-prose whitespace-pre-line text-active">
            {review.reply}
          </p>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {review.status === 'HIDDEN' ? null : (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setText(review.reply ?? '');
              setOpen(true);
            }}
          >
            {review.reply ? 'Modifier la réponse' : 'Répondre'}
          </Button>
        )}
        {review.status === 'PUBLISHED' ? (
          <Button size="sm" variant="ghost" onClick={onReport}>
            Signaler
          </Button>
        ) : null}
      </div>
    </div>
  );
}
