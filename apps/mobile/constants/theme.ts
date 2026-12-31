/**
 * Paradis Immo mobile tokens — charte « Claustra » (docs/brand/charte.md).
 * Alignés sur le web (`apps/web/app/globals.css` / `landing.css`).
 * Palmeraie #0C4A3A · Mangue #FFB627 · Feuille #1F7A55 · Embrun #EDF5EF
 *
 * `primary` (mangue) est une couleur de FOND, avec `onPrimary` par-dessus.
 * Pour un texte, une icône ou un contour, utiliser `primaryInk`.
 *
 * Active scheme comes from bootstrap (`global.__PARADIS_THEME__`) set before
 * expo-router loads, so StyleSheets pick the right palette.
 */
export const lightColors = {
  /** Mangue — boutons, badges, sélection */
  primary: '#FFB627',
  primaryHover: '#F2A512',
  primarySoft: '#FFE9BC',
  primaryMuted: '#EDF5EF',
  /** Texte, icônes et contours d'accent */
  primaryInk: '#0C4A3A',
  navy: '#FFFFFF',
  ink: '#12332A',
  muted: '#4B6259',
  border: '#DCE8E0',
  surface: '#FFFFFF',
  bg: '#F5F9F6',
  search: '#FFFFFF',
  onPrimary: '#0C4A3A',
  /** Texte posé sur une photo, un voile sombre ou une couleur pleine */
  onMedia: '#FFFFFF',
  /** Fond de marque (démarrage), identique dans les deux thèmes */
  brand: '#0C4A3A',
  /** Pastille d'agence sans couleur propre */
  brandLeaf: '#1F7A55',
  danger: '#C62F2F',
  success: '#1F7A55',
  warning: '#B45309',
  warningSoft: '#FFEFC9',
  dangerSoft: '#FEE2E2',
  successSoft: '#DCF1E6',
} as const;

/** Sombre — palmeraie profonde, mangue, embrun */
export const darkColors = {
  primary: '#FFB627',
  primaryHover: '#FFC85C',
  primarySoft: 'rgba(255, 182, 39, 0.22)',
  primaryMuted: 'rgba(255, 182, 39, 0.14)',
  primaryInk: '#FFB627',
  navy: '#0B3128',
  ink: '#EDF5EF',
  muted: '#A3BDB2',
  border: '#1C4F41',
  surface: '#103C31',
  bg: '#08271F',
  search: '#0F382E',
  onPrimary: '#0C4A3A',
  onMedia: '#FFFFFF',
  brand: '#0C4A3A',
  brandLeaf: '#1F7A55',
  danger: '#FF6B62',
  success: '#34C98A',
  warning: '#FF9A4D',
  warningSoft: 'rgba(255, 154, 77, 0.18)',
  dangerSoft: '#3A2A26',
  successSoft: '#14493A',
} as const;

export type ThemeColors = {
  -readonly [K in keyof typeof darkColors]: string;
};

export type ColorScheme = 'light' | 'dark';

declare global {
  // eslint-disable-next-line no-var
  var __PARADIS_THEME__: ColorScheme | undefined;
}

export function getBootColorScheme(): ColorScheme {
  return globalThis.__PARADIS_THEME__ === 'light' ? 'light' : 'dark';
}

export function paletteFor(scheme: ColorScheme): ThemeColors {
  return {
    ...(scheme === 'light' ? lightColors : darkColors),
  };
}

/** Active palette — set at module load from bootstrap scheme. */
export const colors: ThemeColors = paletteFor(getBootColorScheme());

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 9999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const shadows = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: getBootColorScheme() === 'dark' ? 0.35 : 0.06,
    shadowRadius: getBootColorScheme() === 'dark' ? 16 : 20,
    elevation: getBootColorScheme() === 'dark' ? 4 : 3,
  },
} as const;
