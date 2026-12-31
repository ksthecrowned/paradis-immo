import { BrandGlyph } from '@/components/brand-glyph';
import type { ReactNode } from 'react';

/** Page d'état plein écran : introuvable, erreur. */
export function StatusPage({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}): React.JSX.Element {
  return (
    <main className="flex min-h-[70vh] flex-1 flex-col items-center justify-center bg-background px-6 py-16 text-center">
      <BrandGlyph size={92} />
      <h1 className="mt-8 max-w-lg text-balance text-3xl font-display font-extrabold tracking-[-0.04em] text-foreground sm:text-4xl">
        {title}
      </h1>
      <p className="mt-3 max-w-md text-base leading-relaxed text-muted">
        {description}
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>
    </main>
  );
}

export const statusPrimaryClass =
  'inline-flex items-center justify-center rounded-lg bg-action px-5 py-3 text-sm font-semibold text-on-action transition-colors hover:bg-action-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink';
export const statusSecondaryClass =
  'inline-flex items-center justify-center rounded-lg border border-border bg-card px-5 py-3 text-sm font-semibold text-active transition-colors hover:bg-card-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink';
