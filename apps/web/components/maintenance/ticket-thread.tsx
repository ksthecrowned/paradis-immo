'use client';

import { DetailCard } from '@/components/detail';
import { ApiErrorBanner } from '@/components/forms';
import { Button } from '@/components/primitives';
import { ApiError } from '@/lib/api';
import {
  addMaintenanceComment,
  maintenanceStatusLabel,
  type PublicMaintenanceTicketDetail,
} from '@/lib/owner/maintenance';
import { useSession } from 'next-auth/react';
import { useState, type FormEvent } from 'react';

const DATE = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

type Entry = { key: string; at: string; body: string; author: string | null };

/** Échanges et changements d'étape, dans l'ordre où ils ont eu lieu. */
export function TicketThread({
  ticket,
  onChanged,
}: {
  ticket: PublicMaintenanceTicketDetail;
  onChanged: () => Promise<void> | void;
}): React.JSX.Element {
  const { data } = useSession();
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function authorOf(id: string | null): string {
    if (id === ticket.reporterId) return ticket.reporterName ?? 'Locataire';
    if (id && id === data?.user?.id) return 'Vous';
    if (id && id === ticket.assigneeId) return ticket.assigneeName ?? 'Équipe';
    return 'Équipe de gestion';
  }

  const entries: Entry[] = [
    ...ticket.history.map((step, index) => ({
      key: `step-${index}`,
      at: step.createdAt,
      body: `Étape : ${maintenanceStatusLabel(step.to).toLowerCase()}`,
      author: null,
    })),
    ...ticket.comments.map((comment) => ({
      key: comment.id,
      at: comment.createdAt,
      body: comment.body,
      author: authorOf(comment.authorId),
    })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  async function onSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    const text = body.trim();
    if (!text) return;
    setBusy(true);
    setError(null);
    try {
      await addMaintenanceComment(ticket.id, text);
      setBody('');
      await onChanged();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Le message n’est pas parti.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <DetailCard title="Suivi et échanges">
      <div className="p-5">
        {entries.length === 0 ? (
          <p className="text-sm text-muted">
            Aucun échange pour l’instant. Le locataire voit les messages envoyés
            ici.
          </p>
        ) : (
          <ol className="space-y-4">
            {entries.map((entry) =>
              entry.author ? (
                <li
                  key={entry.key}
                  className="max-w-[85%] rounded-2xl bg-card-hover px-4 py-3"
                >
                  <p className="text-xs text-muted">
                    <span className="font-semibold text-active">
                      {entry.author}
                    </span>
                    , {DATE.format(new Date(entry.at))}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-active">
                    {entry.body}
                  </p>
                </li>
              ) : (
                <li
                  key={entry.key}
                  className="flex items-center gap-2.5 text-xs text-muted"
                >
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-[2px] bg-accent"
                  />
                  {entry.body}, {DATE.format(new Date(entry.at))}
                </li>
              ),
            )}
          </ol>
        )}
        <form onSubmit={(e) => void onSubmit(e)} className="mt-5 space-y-3">
          <ApiErrorBanner message={error} className="mb-0" />
          <label className="block">
            <span className="sr-only">Votre message</span>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={2000}
              rows={3}
              placeholder="Écrire au locataire"
              className="block w-full rounded-lg border border-input-border bg-card px-3.5 py-3 text-sm text-active placeholder:text-placeholder focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent-ink/25"
            />
          </label>
          <div className="flex justify-end">
            <Button type="submit" loading={busy} disabled={!body.trim()}>
              Envoyer
            </Button>
          </div>
        </form>
      </div>
    </DetailCard>
  );
}
