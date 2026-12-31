'use client';

import { DashIcon } from '@/components/dash-icon';
import { EmptyState } from '@/components/dashboard/empty-state';
import { useRequireSession } from '@/hooks/use-require-session';
import { ApiError } from '@/lib/api';
import {
  conversationSubject,
  INBOX_CHANGED,
  listManagedConversations,
  type Conversation,
} from '@/lib/conversations';
import { ROUTES } from '@/lib/routes';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

const REFRESH_MS = 15_000;

function when(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  const sameDay = date.toDateString() === new Date().toDateString();
  return new Intl.DateTimeFormat(
    'fr-FR',
    sameDay
      ? { hour: '2-digit', minute: '2-digit' }
      : { day: 'numeric', month: 'short' },
  ).format(date);
}

/** Boîte partagée : la liste reste en place quand on change de conversation. */
export function InboxShell({
  role,
  children,
}: {
  role: 'owner' | 'agent';
  children: ReactNode;
}): React.JSX.Element {
  const { ready } = useRequireSession();
  const params = useParams<{ id?: string }>();
  const selected = params.id;
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [rows, setRows] = useState<Conversation[] | null>(null);
  const [pages, setPages] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const results = await Promise.all(
        Array.from({ length: pages }, (_, index) =>
          listManagedConversations({ page: index + 1, unreadOnly }),
        ),
      );
      const byId = new Map(
        results.flatMap((r) => r.data).map((c) => [c.id, c]),
      );
      setRows([...byId.values()]);
      setHasMore(results[results.length - 1]?.hasMore ?? false);
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger les messages.',
      );
    }
  }, [pages, unreadOnly]);

  useEffect(() => {
    if (!ready) return;
    const refresh = (): void => {
      if (document.visibilityState === 'visible') void load();
    };
    void Promise.resolve().then(refresh);
    const timer = window.setInterval(refresh, REFRESH_MS);
    window.addEventListener(INBOX_CHANGED, refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(INBOX_CHANGED, refresh);
    };
  }, [load, ready]);

  return (
    <section className="space-y-5">
      <h1
        className={`font-display text-[28px] font-bold leading-tight tracking-[-0.03em] text-foreground sm:text-[32px] ${selected ? 'max-lg:sr-only' : ''}`}
      >
        Messages
      </h1>
      <div className="grid h-[calc(100dvh-12.5rem)] min-h-[30rem] overflow-hidden grid-cols-[minmax(0,1fr)] rounded-2xl border border-border bg-table lg:grid-cols-[21rem_minmax(0,1fr)]">
        <div
          className={`min-h-0 min-w-0 flex-col border-border lg:flex lg:border-r ${selected ? 'hidden' : 'flex'}`}
        >
          <div
            className="flex gap-2 border-b border-border p-3"
            role="group"
            aria-label="Filtrer les conversations"
          >
            {[
              { value: false, label: 'Toutes' },
              { value: true, label: 'Non lues' },
            ].map((option) => (
              <button
                key={option.label}
                type="button"
                aria-pressed={unreadOnly === option.value}
                onClick={() => {
                  setUnreadOnly(option.value);
                  setPages(1);
                  setRows(null);
                }}
                className={`h-9 rounded-lg px-3.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink ${unreadOnly === option.value ? 'bg-action text-on-action' : 'text-muted hover:bg-card-hover hover:text-active'}`}
              >
                {option.label}
              </button>
            ))}
          </div>
          {error ? (
            <div role="alert" className="bg-danger/8 px-4 py-3 text-sm text-danger">
              {error}{' '}
              <button
                type="button"
                onClick={() => void load()}
                className="font-semibold underline"
              >
                Réessayer
              </button>
            </div>
          ) : null}
          <div className="min-h-0 flex-1 overflow-y-auto">
            {rows === null ? (
              error ? null : (
                <ul aria-label="Chargement" className="animate-pulse">
                  {[0, 1, 2, 3].map((i) => (
                    <li key={i} className="flex gap-3 px-4 py-4">
                      <span className="size-11 rounded-full bg-card-hover" />
                      <span className="flex-1 space-y-2 pt-1">
                        <span className="block h-3 w-1/2 rounded bg-card-hover" />
                        <span className="block h-3 w-4/5 rounded bg-card-hover" />
                      </span>
                    </li>
                  ))}
                </ul>
              )
            ) : rows.length === 0 ? (
              <EmptyState
                compact
                title={unreadOnly ? 'Tout est lu' : 'Aucun message'}
                description={
                  unreadOnly
                    ? undefined
                    : 'Les questions posées depuis l’application arrivent ici.'
                }
              />
            ) : (
              <ul>
                {rows.map((row) => {
                  const active = row.id === selected;
                  const unread = row.unreadCount > 0 && !active;
                  const name = row.client.name?.trim() || 'Client';
                  return (
                    <li key={row.id} className="border-b border-border">
                      <Link
                        href={ROUTES[role].conversation(row.id)}
                        aria-current={active ? 'true' : undefined}
                        className={`flex gap-3 px-4 py-3.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-ink ${active ? 'bg-card-hover' : 'hover:bg-card-hover/50'}`}
                      >
                        <span
                          aria-hidden
                          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-success/12 text-sm font-bold text-accent-ink"
                        >
                          {name
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((part) => part[0]?.toUpperCase())
                            .join('')}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline gap-2">
                            <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-active">
                              {name}
                            </span>
                            <span className="shrink-0 text-xs text-muted">
                              {when(row.lastMessageAt)}
                            </span>
                          </span>
                          <span className="block truncate text-[13px] text-muted">
                            {conversationSubject(row)}
                          </span>
                          <span className="mt-0.5 flex items-center gap-2">
                            <span
                              className={`min-w-0 flex-1 truncate text-sm ${unread ? 'font-semibold text-active' : 'text-muted'}`}
                            >
                              {row.lastMessagePreview}
                            </span>
                            {unread ? (
                              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-bold text-on-accent">
                                <span className="sr-only">Non lus : </span>
                                {row.unreadCount}
                              </span>
                            ) : null}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
            {hasMore ? (
              <button
                type="button"
                onClick={() => setPages((n) => n + 1)}
                className="flex w-full items-center justify-center gap-1.5 py-4 text-sm font-semibold text-accent-ink hover:underline"
              >
                Voir plus
                <DashIcon
                  icon="solar:alt-arrow-down-linear"
                  width={16}
                  height={16}
                />
              </button>
            ) : null}
          </div>
        </div>
        <div
          className={`min-h-0 min-w-0 flex-col lg:flex ${selected ? 'flex' : 'hidden'}`}
        >
          {children}
        </div>
      </div>
    </section>
  );
}
