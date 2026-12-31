'use client';

import { DashIcon } from '@/components/dash-icon';
import { Button } from '@/components/primitives';
import { useRequireSession } from '@/hooks/use-require-session';
import { ApiError } from '@/lib/api';
import {
  conversationSubject,
  getConversation,
  listMessages,
  markConversationRead,
  mergeMessages,
  notifyInboxChanged,
  sendMessage,
  type ChatMessage,
  type ConversationDetail,
} from '@/lib/conversations';
import { ROUTES } from '@/lib/routes';
import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

const POLL_MS = 5000;
const PAGE = 50;

const DAY = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const HOUR = new Intl.DateTimeFormat('fr-FR', {
  hour: '2-digit',
  minute: '2-digit',
});

function reason(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export function ConversationView({
  role,
  conversationId,
}: {
  role: 'owner' | 'agent';
  conversationId: string;
}): React.JSX.Element {
  const { ready } = useRequireSession();
  const [conversation, setConversation] = useState<ConversationDetail | null>(
    null,
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const lastRead = useRef<string | null>(null);
  const newestId = messages[messages.length - 1]?.id;

  const refresh = useCallback(async () => {
    const [detail, latest] = await Promise.all([
      getConversation(conversationId),
      listMessages(conversationId),
    ]);
    setConversation(detail);
    setMessages((current) => mergeMessages(current, latest));
    const last = latest[latest.length - 1];
    if (last && last.id !== lastRead.current) {
      await markConversationRead(conversationId, last.id);
      lastRead.current = last.id;
      notifyInboxChanged();
    }
    return latest;
  }, [conversationId]);

  const start = useCallback(async () => {
    try {
      const latest = await refresh();
      setHasOlder(latest.length === PAGE);
      setError(null);
    } catch (err) {
      setError(reason(err, 'Impossible d’ouvrir la conversation.'));
    }
  }, [refresh]);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    let timer: number | undefined;
    const poll = (): void => {
      timer = window.setTimeout(() => {
        // Un onglet en arrière-plan ne marque rien comme lu.
        const task =
          document.visibilityState === 'visible'
            ? refresh().then(() => active && setStale(false))
            : Promise.resolve();
        void task
          .catch(() => active && setStale(true))
          .finally(() => {
            if (active) poll();
          });
      }, POLL_MS);
    };
    void Promise.resolve()
      .then(start)
      .then(() => {
        if (active) poll();
      });
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [ready, refresh, start]);

  // Seul un nouveau message fait descendre, pas la lecture des anciens.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [newestId]);

  async function loadOlder(): Promise<void> {
    const oldest = messages[0];
    if (!oldest) return;
    try {
      const older = await listMessages(conversationId, oldest.createdAt);
      setMessages((current) => mergeMessages(current, older));
      setHasOlder(older.length === PAGE);
    } catch {
      setStale(true);
    }
  }

  async function submit(): Promise<void> {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setSendError(null);
    try {
      const sent = await sendMessage(conversationId, body);
      setMessages((current) => mergeMessages(current, [sent]));
      setDraft('');
      notifyInboxChanged();
    } catch (err) {
      setSendError(reason(err, 'Le message n’est pas parti. Réessayez.'));
    } finally {
      setSending(false);
    }
  }

  if (error || !conversation) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center text-sm text-muted">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <Button variant="secondary" onClick={() => void start()}>
              Réessayer
            </Button>
          </>
        ) : (
          <p>Chargement…</p>
        )}
      </div>
    );
  }

  const paths = ROUTES[role];
  const context = contextLink(role, conversation);
  const lastMine = [...messages].reverse().find((m) => m.mine && !m.deletedAt);
  const read =
    lastMine != null &&
    conversation.otherLastReadAt != null &&
    conversation.otherLastReadAt >= lastMine.createdAt;

  return (
    <>
      <header className="flex items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
        <Link
          href={paths.inbox}
          aria-label="Retour aux messages"
          className="inline-flex size-10 items-center justify-center rounded-lg text-muted hover:bg-card-hover lg:hidden"
        >
          <DashIcon icon="solar:alt-arrow-left-linear" width={22} height={22} />
        </Link>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[17px] font-bold text-active">
            {conversation.client.name?.trim() || 'Client'}
          </h2>
          <p className="truncate text-sm text-muted">
            {conversationSubject(conversation)}
          </p>
        </div>
        {context ? (
          <Link
            href={context.href}
            className="inline-flex h-10 shrink-0 items-center rounded-lg border border-border px-3.5 text-sm font-semibold text-active transition-colors hover:bg-card-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink"
          >
            {context.label}
          </Link>
        ) : null}
      </header>
      {stale ? (
        <p role="status" className="bg-warning/15 px-5 py-2 text-center text-sm text-active">
          Connexion perdue. Les nouveaux messages arriveront dès son retour.
        </p>
      ) : null}
      <div
        ref={scroller}
        className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6"
        tabIndex={0}
        role="log"
        aria-label="Messages"
      >
        {hasOlder ? (
          <button
            type="button"
            onClick={() => void loadOlder()}
            className="mx-auto mb-3 block text-sm font-semibold text-accent-ink hover:underline"
          >
            Messages précédents
          </button>
        ) : null}
        <ol>
          {messages.map((message, index) => {
            const previous = messages[index - 1];
            const newDay =
              !previous ||
              new Date(previous.createdAt).toDateString() !==
                new Date(message.createdAt).toDateString();
            const team = message.side === 'TEAM';
            const newAuthor =
              newDay ||
              previous?.side !== message.side ||
              previous?.senderName !== message.senderName;
            return (
              <li key={message.id} className="flex flex-col">
                {newDay ? (
                  <p className="mb-2 mt-5 text-center text-[13px] font-semibold text-muted first-letter:uppercase">
                    {DAY.format(new Date(message.createdAt))}
                  </p>
                ) : null}
                {message.side === 'SYSTEM' ? (
                  <p className="my-1 text-center text-[13px] text-muted">
                    {message.displayBody}
                  </p>
                ) : (
                  <div
                    className={`max-w-[min(34rem,85%)] rounded-2xl px-4 py-2.5 ${newAuthor ? 'mt-3' : 'mt-1'} ${team ? 'self-end rounded-br-md bg-action text-on-action' : 'self-start rounded-bl-md bg-card-hover text-active'}`}
                  >
                    {team && !message.mine && newAuthor && message.senderName ? (
                      <p className="mb-0.5 text-[13px] font-semibold opacity-85">
                        {message.senderName}
                      </p>
                    ) : null}
                    <p
                      className={`whitespace-pre-wrap break-words text-[15px] leading-relaxed ${message.deletedAt ? 'italic opacity-70' : ''}`}
                    >
                      {message.displayBody}
                    </p>
                    <p
                      className={`mt-0.5 text-right text-xs ${team ? 'opacity-75' : 'text-muted'}`}
                    >
                      {HOUR.format(new Date(message.createdAt))}
                      {message.id === lastMine?.id
                        ? read
                          ? ', lu'
                          : ', envoyé'
                        : ''}
                    </p>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      {conversation.status === 'OPEN' ? (
        <form
          className="border-t border-border p-3 sm:p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {sendError ? (
            <p role="alert" className="mb-2 text-sm text-danger">
              {sendError}
            </p>
          ) : null}
          <div className="flex items-end gap-2.5">
            <label className="min-w-0 flex-1">
              <span className="sr-only">Votre réponse</span>
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === 'Enter' &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault();
                    void submit();
                  }
                }}
                maxLength={5000}
                rows={2}
                placeholder="Votre réponse"
                className="block max-h-40 w-full resize-none rounded-lg border border-input-border bg-card px-3.5 py-3 text-[15px] text-active placeholder:text-placeholder focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent-ink/25"
              />
            </label>
            <Button type="submit" loading={sending} disabled={!draft.trim()}>
              Envoyer
            </Button>
          </div>
        </form>
      ) : (
        <p className="border-t border-border p-5 text-center text-sm text-muted">
          Cette conversation est fermée.
        </p>
      )}
    </>
  );
}

function contextLink(
  role: 'owner' | 'agent',
  conversation: ConversationDetail,
): { href: string; label: string } | null {
  const paths = ROUTES[role];
  if (conversation.contextId) {
    if (conversation.contextType === 'LEASE') {
      return { href: paths.lease(conversation.contextId), label: 'Voir le bail' };
    }
    if (conversation.contextType === 'MAINTENANCE') {
      return {
        href: paths.maintenanceTicket(conversation.contextId),
        label: 'Voir la demande',
      };
    }
    if (conversation.contextType === 'VISIT') {
      return { href: paths.visits, label: 'Voir les visites' };
    }
    if (conversation.contextType === 'BOOKING') {
      return { href: paths.bookings, label: 'Voir les séjours' };
    }
  }
  return conversation.propertyId
    ? { href: paths.property(conversation.propertyId), label: 'Voir le bien' }
    : null;
}
