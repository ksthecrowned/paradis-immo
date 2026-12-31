/**
 * Paradis Immo mobile tokens (docs/brand/charte.md, « Application mobile »).
 * Nuit #0A120F · Mangue #FFB627 · Palmeraie #0C4A3A · Embrun #F4F8F6
 *
 * Le thème sombre est celui par défaut ; le clair garde les mêmes formes.
 * `primary` (mangue) est une couleur de FOND, avec `onPrimary` par-dessus.
 * Pour un texte, une icône ou un contour d'accent, utiliser `primaryInk`.
 * Un élément choisi (filtre, onglet, créneau) utilise `selected`, pas `primary`.
 *
 * Active scheme comes from bootstrap (`global.__PARADIS_THEME__`) set before
 * expo-router loads, so StyleSheets pick the right palette.
 */
export const lightColors = {
  /** Mangue — action principale, badges */
  primary: '#FFB627',
  primaryHover: '#F2A512',
  primarySoft: '#FFE9BC',
  primaryMuted: '#E6F0EB',
  /** Texte, icônes et contours d'accent */
  primaryInk: '#0C4A3A',
  /** Élément choisi : filtre, onglet, créneau */
  selected: '#13201B',
  onSelected: '#FFFFFF',
  /** Barres flottantes posées sur le contenu */
  floating: '#FFFFFF',
  navy: '#F4F7F5',
  ink: '#13201B',
  muted: '#52605A',
  border: '#DCE5E0',
  surface: '#FFFFFF',
  bg: '#F4F7F5',
  /** Haut du dégradé de fond */
  bgTop: '#E6F0EB',
  search: '#FFFFFF',
  onPrimary: '#13201B',
  /** Texte posé sur une photo, un voile sombre ou une couleur pleine */
  onMedia: '#FFFFFF',
  /** Fond de marque (démarrage), identique dans les deux thèmes */
  brand: '#0C4A3A',
  /** Pastille d'agence sans couleur propre */
  brandLeaf: '#1F7A55',
  danger: '#B93224',
  success: '#1F7A55',
  warning: '#8A5200',
  warningSoft: '#FFEFC9',
  dangerSoft: '#FDE7E2',
  successSoft: '#DCF1E6',
} as const;

/** Sombre — nuit, surfaces à peine éclairées, mangue */
export const darkColors = {
  primary: '#FFB627',
  primaryHover: '#FFC85C',
  primarySoft: 'rgba(255, 182, 39, 0.22)',
  primaryMuted: 'rgba(255, 255, 255, 0.08)',
  primaryInk: '#FFB627',
  selected: '#FFFFFF',
  onSelected: '#13201B',
  floating: '#1C2824',
  navy: '#0A120F',
  ink: '#F4F8F6',
  muted: '#A6B5AE',
  border: '#293630',
  surface: '#151F1B',
  bg: '#0A120F',
  bgTop: '#13231C',
  search: '#17221D',
  onPrimary: '#13201B',
  onMedia: '#FFFFFF',
  brand: '#0C4A3A',
  brandLeaf: '#1F7A55',
  danger: '#FF7A6B',
  success: '#7FDCB0',
  warning: '#FFC46B',
  warningSoft: 'rgba(255, 196, 107, 0.16)',
  dangerSoft: '#3A221E',
  successSoft: '#173529',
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

    shadowOpacity: getBootColorScheme() === 'dark' ? 0 : 0.05,

    shadowRadius: getBootColorScheme() === 'dark' ? 16 : 20,

    elevation: getBootColorScheme() === 'dark' ? 0 : 2,

  },

} as const;


