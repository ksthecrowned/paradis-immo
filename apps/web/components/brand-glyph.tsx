/**
 * Symbole « Claustra » : le P de Paradis en cinq carreaux, dont un allumé.
 * Les carreaux suivent `--brand-mark` (palmeraie sur clair, blanc sur sombre).
 * Voir docs/brand/charte.md.
 */
export function BrandGlyph({
  size = 40,
  className = '',
}: {
  /** Hauteur en pixels ; la largeur suit le rapport 60:92. */
  size?: number;
  className?: string;
}): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 60 92"
      width={Math.round((size * 60) / 92)}
      height={size}
      className={`shrink-0 ${className}`}
      aria-hidden
      focusable="false"
    >
      <path
        fill="var(--brand-mark)"
        d="M0 28A28 28 0 0 1 28 0V28ZM32 0A28 28 0 0 1 60 28H32ZM32 32H60A28 28 0 0 1 32 60ZM0 64H28A28 28 0 0 1 0 92Z"
      />
      <path fill="#ffb627" d="M0 32H28V60H0Z" />
    </svg>
  );
}
