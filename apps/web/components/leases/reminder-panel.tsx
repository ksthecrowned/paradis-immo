'use client';

import { DashIcon } from '@/components/dash-icon';
import { ApiError } from '@/lib/api';
import { sendLeaseReminder } from '@/lib/owner/arrears';
import { useState } from 'react';

type Channel = 'WHATSAPP' | 'PUSH';

const CHANNELS: Array<{ key: Channel; label: string; icon: string }> = [
  { key: 'WHATSAPP', label: 'WhatsApp', icon: 'solar:chat-round-dots-linear' },
  { key: 'PUSH', label: 'Application', icon: 'solar:smartphone-linear' },
];

export interface ReminderPanelProps {
  leaseId: string;
  tenantName: string | null;
  /** Sans compte, le locataire n'est joignable que sur WhatsApp. */
  hasAccount: boolean;
  propertyTitle: string;
  amountLabel: string;
  overdueCount: number;
  /** Affiché seulement quand la loi et le retard le permettent. */
  onFormalNotice?: () => void;
  formalNoticeBusy?: boolean;
  formalNoticeDays: number;
}

/** Relance d'un loyer en retard : canal, message modifiable, envoi. */
export function ReminderPanel({
  leaseId,
  tenantName,
  hasAccount,
  propertyTitle,
  amountLabel,
  overdueCount,
  onFormalNotice,
  formalNoticeBusy = false,
  formalNoticeDays,
}: ReminderPanelProps): React.JSX.Element {
  const [channel, setChannel] = useState<Channel>('WHATSAPP');
  const [message, setMessage] = useState(
    `Bonjour${tenantName ? ` ${tenantName}` : ''}, ${
      overdueCount > 1
        ? `${overdueCount} loyers ne sont pas encore arrivés`
        : 'votre loyer n’est pas encore arrivé'
    } pour ${propertyTitle} (${amountLabel}). Pouvez-vous le régler cette semaine ? Répondez-nous si vous avez une difficulté.`,
  );
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);

  async function handleSend(): Promise<void> {
    setState('busy');
    setError(null);
    try {
      const result = await sendLeaseReminder(leaseId, {
        channel,
        message: message.trim(),
      });
      if (!result.sent) throw new Error('Le rappel n’est pas parti.');
      setState('done');
    } catch (err) {
      setState('idle');
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Le rappel n’a pas pu être envoyé.',
      );
    }
  }

  const label = CHANNELS.find((item) => item.key === channel)!.label;

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <h2 className="text-[17px] font-bold text-active">
        Relancer {tenantName ?? 'le locataire'}
      </h2>

      {state === 'done' ? (
        <div
          role="status"
          className="mt-3.5 flex gap-3.5 rounded-[10px] bg-success/12 p-4 text-success"
        >
          <DashIcon
            icon="solar:check-circle-bold"
            width={26}
            height={26}
            className="shrink-0"
          />
          <div>
            <p className="font-bold">Rappel transmis par {label}</p>
            <button
              type="button"
              onClick={() => setState('idle')}
              className="mt-1 text-sm underline underline-offset-2"
            >
              Écrire un autre message
            </button>
          </div>
        </div>
      ) : (
        <>
          {hasAccount ? (
            <div className="mt-3.5 flex flex-wrap gap-2">
              {CHANNELS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={channel === item.key}
                  onClick={() => setChannel(item.key)}
                  className={`inline-flex h-10 items-center gap-2 rounded-[9px] border px-3 text-sm font-semibold text-active transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink ${channel === item.key ? 'border-accent-ink bg-card-hover' : 'border-input-border hover:bg-card-hover'}`}
                >
                  <DashIcon icon={item.icon} width={18} height={18} />
                  {item.label}
                </button>
              ))}
            </div>
          ) : null}
          <label className="mt-3 block">
            <span className="sr-only">Message</span>
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              rows={6}
              maxLength={500}
              className="block w-full resize-y rounded-[10px] border-0 bg-search px-4 py-3.5 text-[15px] leading-relaxed text-foreground focus:ring-2 focus:ring-accent-ink"
            />
          </label>
          {error ? (
            <p role="alert" className="mt-2 text-sm text-danger">
              {error}
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={state === 'busy' || message.trim() === ''}
            className="mt-3 inline-flex h-11.5 w-full items-center justify-center gap-2 rounded-[9px] bg-action text-sm font-semibold text-on-action transition-colors hover:bg-action-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
          >
            <DashIcon icon="solar:plain-linear" width={18} height={18} />
            {state === 'busy' ? 'Envoi…' : `Envoyer par ${label}`}
          </button>
        </>
      )}

      {onFormalNotice ? (
        <button
          type="button"
          onClick={onFormalNotice}
          disabled={formalNoticeBusy}
          className="mt-2.5 inline-flex h-11 w-full items-center justify-center rounded-[9px] border border-danger/40 text-sm font-semibold text-danger transition-colors hover:bg-danger/10 disabled:opacity-60"
        >
          {formalNoticeBusy ? 'Génération…' : 'Émettre une mise en demeure'}
        </button>
      ) : (
        <p className="mt-3 text-sm text-muted">
          La mise en demeure devient possible après {formalNoticeDays} jours de
          retard.
        </p>
      )}
    </section>
  );
}
