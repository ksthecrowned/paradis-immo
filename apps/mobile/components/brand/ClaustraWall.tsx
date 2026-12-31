import Svg, { ClipPath, Defs, G, Image, Path, Rect } from 'react-native-svg';
import type { ImageSourcePropType } from 'react-native';

type Tile = { d: string; fill: string };

const LEAF = '#1F7A55';
const MANGO = '#FFB627';
const MIST = '#EDF5EF';

/** Quatre carreaux en haut, quatre dessous : le motif du logo, étendu. */
const TILES: Tile[] = [
  { fill: LEAF, d: 'M0 150A150 150 0 0 1 150 0V150Z' },
  { fill: MIST, d: 'M160 0A150 150 0 0 1 310 150H160Z' },
  { fill: LEAF, d: 'M320 150A150 150 0 0 1 470 0V150Z' },
  { fill: MANGO, d: 'M480 0A150 150 0 0 1 630 150H480Z' },
];

const OPENINGS = [
  'M0 310A150 150 0 0 1 150 160V310Z',
  'M160 160H310V310H160Z',
  'M320 160H470V310H320Z',
  'M480 160A150 150 0 0 1 630 310H480Z',
  'M0 320H150V470H0Z',
  'M160 320H310V470H160Z',
  'M320 320H470V470H320Z',
  'M480 320H630V470H480Z',
].join('');

/** Mur de claustra : une photo vue à travers les ouvertures. */
export function ClaustraWall({
  source,
  width,
}: {
  source: ImageSourcePropType;
  width: number;
}): React.JSX.Element {
  return (
    <Svg width={width} height={(width * 470) / 630} viewBox="0 0 630 470">
      <Defs>
        <ClipPath id="openings">
          <Path d={OPENINGS} />
        </ClipPath>
      </Defs>
      {TILES.map((tile) => (
        <Path key={tile.d} d={tile.d} fill={tile.fill} />
      ))}
      <G clipPath="url(#openings)">
        <Rect y={160} width={630} height={310} fill={MANGO} />
        <Image
          href={source}
          y={160}
          width={630}
          height={310}
          preserveAspectRatio="xMidYMid slice"
        />
      </G>
    </Svg>
  );
}
