import { BrandGlyph } from '@/components/brand-glyph';

export function BrandMark({ compact = false }: { compact?: boolean }): React.JSX.Element {
  return (
    <div className="flex items-center gap-2.5">
      <BrandGlyph size={38} />
      {!compact ? (
        <span className="text-[19px] font-display font-extrabold tracking-[-0.04em] text-foreground">
          Paradis Immo
        </span>
      ) : null}
    </div>
  );
}
