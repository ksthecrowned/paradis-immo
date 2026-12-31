import { BrandGlyph } from '@/components/brand-glyph';
import Link from 'next/link';

export function LandingLogo({
  className = '',
  textClassName = '',
  /** Hide the wordmark — mark only. */
  markOnly = false,
  size = 40,
}: {
  className?: string;
  textClassName?: string;
  markOnly?: boolean;
  size?: number;
}): React.JSX.Element {
  return (
    <Link
      href="/"
      aria-label="Paradis Immo, accueil"
      className={`inline-flex items-center gap-2.5 ${className}`}
    >
      <BrandGlyph size={size} />
      {!markOnly ? (
        <span
          className={`whitespace-nowrap text-[22px] font-extrabold leading-none tracking-[-0.04em] text-[var(--lp-ink)] ${textClassName}`}
        >
          Paradis Immo
        </span>
      ) : null}
    </Link>
  );
}
