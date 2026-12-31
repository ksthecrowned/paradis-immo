import Svg, { Path } from 'react-native-svg';

/** Symbole de Paradis Immo, sans le nom. */
export function BrandGlyph({
  height = 32,
  color,
}: {
  height?: number;
  color: string;
}): React.JSX.Element {
  return (
    <Svg width={(height * 60) / 92} height={height} viewBox="0 0 60 92">
      <Path
        fill={color}
        d="M0 28A28 28 0 0 1 28 0V28ZM32 0A28 28 0 0 1 60 28H32ZM32 32H60A28 28 0 0 1 32 60ZM0 64H28A28 28 0 0 1 0 92Z"
      />
      <Path fill="#FFB627" d="M0 32H28V60H0Z" />
    </Svg>
  );
}
