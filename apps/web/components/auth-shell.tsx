import { BrandGlyph } from '@/components/brand-glyph';
import { ClaustraWall } from '@/components/landing/claustra-wall';
import Link from 'next/link';
import type { ReactNode } from 'react';

/** Cadre commun connexion / inscription : formulaire à gauche, marque à droite. */
export function AuthShell({
  title,
  description,
  topRight,
  children,
}: {
  title: string;
  description: string;
  topRight?: ReactNode;
  children: ReactNode;
}): React.JSX.Element {
  return (
    <main className="grid min-h-screen bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,46%)]">
      <div className="flex min-h-screen flex-col px-5 py-6 sm:px-10">
        <header className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 rounded-lg text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink"
          >
            <BrandGlyph size={36} />
            <span className="text-lg font-display font-extrabold tracking-[-0.04em]">
              Paradis Immo
            </span>
          </Link>
          {topRight}
        </header>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-100">
            <h1 className="text-balance text-[34px] font-display font-extrabold leading-[1.1] tracking-[-0.04em] text-foreground">
              {title}
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-muted">
              {description}
            </p>
            <div className="mt-8">{children}</div>
          </div>
        </div>
      </div>
      <aside
        className="brand-panel relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-12"
        aria-hidden
      >
        <p className="relative z-10 max-w-md text-balance text-[34px] font-display font-extrabold leading-[1.12] tracking-[-0.04em]">
          Vos biens, vos baux et vos loyers, au même endroit.
        </p>
        <ClaustraWall className="mx-auto mt-10 h-[min(64vh,640px)] w-auto" />
      </aside>
    </main>
  );
}
