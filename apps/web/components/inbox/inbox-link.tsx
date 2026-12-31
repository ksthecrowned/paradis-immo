'use client';

import { DashIcon } from '@/components/dash-icon';
import { INBOX_CHANGED, managedUnreadCount } from '@/lib/conversations';
import { ROUTES } from '@/lib/routes';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

const REFRESH_MS = 60_000;

/** Accès aux messages, avec le nombre de conversations non lues. */
export function InboxLink({
  role,
}: {
  role: 'owner' | 'agent';
}): React.JSX.Element {
  const { status } = useSession();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (status !== 'authenticated') return;
    let active = true;
    const refresh = (): void => {
      if (document.visibilityState !== 'visible') return;
      managedUnreadCount()
        .then((next) => active && setCount(next))
        // Le badge est accessoire : la boîte affiche elle-même ses erreurs.
        .catch(() => undefined);
    };
    refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    window.addEventListener(INBOX_CHANGED, refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener(INBOX_CHANGED, refresh);
    };
  }, [status]);

  return (
    <Link
      href={ROUTES[role].inbox}
      aria-label={count > 0 ? `Messages, ${count} non lus` : 'Messages'}
      title="Messages"
      className="relative inline-flex size-10 items-center justify-center rounded-lg text-muted transition-colors hover:bg-card-hover hover:text-active focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink"
    >
      <DashIcon icon="solar:chat-round-line-linear" width={22} height={22} />
      {count > 0 ? (
        <span className="absolute right-0.5 top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-on-accent">
          {count > 9 ? '9+' : count}
        </span>
      ) : null}
    </Link>
  );
}
