# Charte graphique « Claustra »

Identité de Paradis Immo adoptée le 30 décembre 2026. Elle remplace la palette charbon / champagne / ivoire. Aperçu : ouvrir [planches/claustra.html](planches/claustra.html) dans un navigateur. Avancement : [reprise.md](reprise.md). Écrans de référence, cliquables : [maquettes/](maquettes/README.md).

## L'idée

Le « P » de Paradis est construit comme un claustra, le mur ajouré des maisons tropicales. Un seul carreau est allumé : quelqu'un vous attend, c'est chez vous.

Le nom s'écrit **Paradis Immo** partout, jamais « Paradis Immobilier ».

## Logo

| Usage | Fichier |
|---|---|
| Symbole sur fond clair | `logo/logo-mark.svg` |
| Symbole sur fond sombre ou palmeraie | `logo/logo-mark-white.svg` |
| Une seule couleur (tampon, gravure) | `logo/logo-mark-mono.svg` |
| Symbole et nom, fond clair | `logo/logo-lockup.svg` |
| Symbole et nom, fond sombre | `logo/logo-lockup-white.svg` |
| Pastille d'application | `logo/app-tile.svg` |

- Garder autour du logo un vide au moins égal à un carreau.
- Le carreau allumé est toujours celui du milieu à gauche : mangue, ou blanc sur fond mangue.
- Ne pas étirer, incliner, ombrer ni recolorer le symbole.

## Couleurs

| Nom | Valeur | Rôle |
|---|---|---|
| Palmeraie | `#0C4A3A` | Couleur dominante : grands fonds, titres, liens en thème clair |
| Mangue | `#FFB627` | Boutons en thème sombre, repères, badges |
| Feuille | `#1F7A55` | Motif, succès, avatars |
| Embrun | `#EDF5EF` | Fonds doux, champs |
| Nuit | `#0A120F`, cartes `#151F1B` | Fond de l'application mobile, sombre par défaut |

**Bouton principal.** Sur l'espace de gestion, il est palmeraie en clair et mangue en sombre : utiliser `bg-action` avec `text-on-action`, jamais `bg-accent`. Dans l'application mobile, il est mangue sur la nuit et palmeraie en clair. L'élément choisi (onglet, date, filtre) y est blanc sur la nuit : `colors.selected` et `colors.onSelected`.

**Rouge et orange.** Le rouge signale un retard ou un échec, l'orange une action attendue. Un loyer à venir reste gris.

**La mangue est une couleur de fond.** Sur blanc, un texte mangue est illisible. Pour un texte, une icône ou un contour d'accent, utiliser la variante « ink », qui vaut palmeraie en clair et mangue en sombre :

| Surface | Fond | Texte par-dessus | Texte, icône, contour |
|---|---|---|---|
| Espace de gestion (`apps/web/app/globals.css`) | `bg-accent` | `text-on-accent` | `text-accent-ink`, `border-accent-ink` |
| Site public (`apps/web/app/landing.css`) | `--lp-primary` | `--lp-on-primary` | `--lp-primary-ink` |
| Mobile (`apps/mobile/constants/theme.ts`) | `colors.primary` | `colors.onPrimary` | `colors.primaryInk` |

Sur le site public, poser la classe `lp-dark` sur toute section à fond palmeraie : les accents et le logo s'y adaptent. Sur mobile, un texte posé sur une photo utilise `colors.onMedia`. Les badges d'état utilisent `successSoft`, `warningSoft` et `dangerSoft` en fond ; sur le web, un texte sur `bg-warning` utilise `text-on-warning`.

## Typographie

| Police | Usage |
|---|---|
| Bricolage Grotesque | Logo, titres et montants du web (`font-display`), site public. Titres en 800, interlettrage serré |
| Instrument Sans | Tout le reste du web et toute l'application mobile, de 400 à 700 |

Le web charge les deux dans `apps/web/app/layout.tsx`. Le mobile embarque Instrument Sans dans `apps/mobile/assets/fonts` : toujours passer par `Text` et `TextInput` de `components/ui/Text.tsx`, qui choisissent le bon fichier selon la graisse.

## Motif

`ClaustraWall` (`apps/web/components/landing/claustra-wall.tsx`) décline les carreaux du logo en mur, avec une photo vue à travers. Une seule fois par page ou par support, en grand.

## PDF

Tous les PDF passent par `drawBrandHeader` (`apps/api/src/documents/brand-pdf.ts`).

## Changer une couleur

Modifier ensemble `globals.css`, `landing.css`, `theme.ts` et `brand-pdf.ts`, puis ce document.
