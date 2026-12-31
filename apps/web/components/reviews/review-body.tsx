import { reviewSource, type AgencyReview } from '@/lib/reviews';

const DATE = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' });

export function Stars({ rating }: { rating: number }): React.JSX.Element {
  return (
    <span
      role="img"
      aria-label={`${rating} sur 5`}
      className="text-lg leading-none tracking-wide text-accent"
    >
      {'★'.repeat(rating)}
      <span className="text-border">{'★'.repeat(5 - rating)}</span>
    </span>
  );
}

/** Note, auteur, contexte et texte d'un avis. */
export function ReviewBody({
  review,
}: {
  review: AgencyReview;
}): React.JSX.Element {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Stars rating={review.rating} />
        <span className="font-semibold text-active">{review.authorName}</span>
        <span className="text-sm text-muted">
          {[
            reviewSource(review.sourceType),
            DATE.format(new Date(review.createdAt)),
          ]
            .filter(Boolean)
            .join(', ')}
        </span>
      </div>
      <p className="max-w-prose whitespace-pre-line text-active">
        {review.body}
      </p>
    </div>
  );
}
