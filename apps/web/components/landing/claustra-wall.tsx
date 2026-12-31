/** Carreaux pleins du haut du mur (150 px, joints de 10 px). */
const TILES = [
  { fill: '#1f7a55', d: 'M0 150A150 150 0 0 1 150 0V150Z' },
  { fill: '#edf5ef', d: 'M160 0A150 150 0 0 1 310 150H160Z' },
  { fill: '#1f7a55', d: 'M320 150A150 150 0 0 1 470 0V150Z' },
  { fill: '#ffb627', d: 'M480 0A150 150 0 0 1 630 150H480Z' },
  { fill: '#ffb627', d: 'M0 160H150V310H0Z' },
  { fill: '#1f7a55', d: 'M310 160A150 150 0 0 1 160 310V160Z' },
  { fill: '#8cc9a8', d: 'M470 310A150 150 0 0 1 320 160H470Z' },
  { fill: '#1f7a55', d: 'M630 160A150 150 0 0 1 480 310V160Z' },
] as const;

/** Ouvertures du mur : la maison se découvre à travers. */
const OPENINGS = [
  'M0 470A150 150 0 0 1 150 320V470Z',
  'M160 320H310V470H160Z',
  'M320 320H470V470H320Z',
  'M480 320A150 150 0 0 1 630 470H480Z',
  'M0 480H150V630H0Z',
  'M160 480H310V630H160Z',
  'M320 480H470V630H320Z',
  'M480 480H630V630H480Z',
  'M0 640H150V790H0Z',
  'M160 640H310V790H160Z',
  'M320 640H470V790H320Z',
  'M480 640H630V790H480Z',
] as const;

/**
 * Mur de claustra — motif de marque, décliné du symbole.
 * Voir docs/brand/charte.md.
 */
export function ClaustraWall({
  className = '',
}: {
  className?: string;
}): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 630 790"
      className={className}
      role="img"
      aria-label="Une maison éclairée, vue à travers un mur de claustra"
    >
      <defs>
        <clipPath id="claustra-openings">
          <path d={OPENINGS.join('')} />
        </clipPath>
      </defs>
      {TILES.map((tile) => (
        <path key={tile.d} d={tile.d} fill={tile.fill} />
      ))}
      <g clipPath="url(#claustra-openings)">
        <rect y="320" width="630" height="470" fill="#ffb627" />
        <image
          href="/landing/hero-house.png"
          x="-76"
          y="270"
          width="782"
          height="521"
        />
      </g>
    </svg>
  );
}
