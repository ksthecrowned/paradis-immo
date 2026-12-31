/**
 * Instrument Sans, un fichier par graisse : React Native choisit la graisse
 * par le nom de la famille, pas par `fontWeight`.
 */
export const FONT_FILES = {
  'Instrument-400': require('@/assets/fonts/InstrumentSans_400Regular.ttf'),
  'Instrument-500': require('@/assets/fonts/InstrumentSans_500Medium.ttf'),
  'Instrument-600': require('@/assets/fonts/InstrumentSans_600SemiBold.ttf'),
  'Instrument-700': require('@/assets/fonts/InstrumentSans_700Bold.ttf'),
} as const;

export type FontFamily = keyof typeof FONT_FILES;

/**
 * Les titres restent en demi-gras : sur fond sombre, une graisse plus forte
 * alourdit l'écran. Le gras complet est réservé à la marque (900).
 */
export function fontFamilyFor(
  weight: string | number | null | undefined,
): FontFamily {
  if (weight === 'bold') return 'Instrument-600';
  const n = Number(weight);
  if (!Number.isFinite(n) || n < 450) return 'Instrument-400';
  if (n < 550) return 'Instrument-500';
  if (n < 850) return 'Instrument-600';
  return 'Instrument-700';
}
