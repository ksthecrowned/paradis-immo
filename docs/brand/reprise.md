# Charte « Claustra » : où reprendre

État au 31 décembre 2026. **Rien n'est committé** : tout est dans l'arbre de travail, branche `main`.

## Fait

- **Site et espace de gestion** : couleurs claires et sombres, police, logo, favicon, nom « Paradis Immo ». Nouvelle accroche et mur de claustra en page d'accueil. Les annonces qui défilaient dans le haut de page n'y sont plus ; elles restent dans la section « Biens » juste en dessous.
- **Site, corrections au passage** : l'en-tête débordait sur téléphone, et le bouton de menu s'affichait aussi sur ordinateur.
- **Application mobile** : `constants/theme.ts`, environ 260 usages de couleur revus pour rester lisibles sur la mangue, icônes, écran de démarrage, icône de notification, `app.json`.
- **PDF** (six modèles) : en-tête commun `drawBrandHeader`. Dans la quittance, la flèche de la période s'imprimait mal ; elle est remplacée par « au ».
- **Charte** : [charte.md](charte.md), logos dans `logo/`, planche dans `planches/`.

- **31 décembre, icônes Android** : `apps/mobile/android/app/src` régénéré avec les nouvelles icônes et couleurs. Dans `app.json`, l'écran de démarrage utilisait `width` et `height`, qu'Expo ignore ; remplacés par `imageWidth: 250`.
- **31 décembre, espace de gestion** : badges « Vendu » et « Sous offre », pastille d'état sur les photos, boutons de la vitrine d'agence (fond inexistant), encadré « Client propriétaire », flèches en double du calendrier des visites, deux icônes qui n'existaient pas (`bills-bold`, `calendar-minus-linear`).
- **31 décembre, mobile en sombre** : exemples de saisie, badges d'état, bandeau « indisponible » et bouton « … » de la fiche d'un bien. Nouvelles couleurs `successSoft` et `dangerSoft`.
- **Documentation** : charte liée dans `docs/README.md`, `README.md` et `resources/figma-design.md`.

## Vérifié (sur une copie, hors du dépôt)

| Partie | Résultat |
|---|---|
| Web | Build réussi, lint sans erreur, types sans erreur. Espaces agence, propriétaire et administration regardés connectés, en clair et en sombre, avec les données de démonstration |
| Mobile | 24 écrans rendus dans un navigateur, en clair et en sombre. Tests : 124 réussis sur 125 ; l'échec (`activity.test.ts`) vient du fuseau horaire attendu par le test |
| API | Types sans erreur ; tests `receipt-pdf` réussis ; quittance regardée après le changement de la flèche |

Non vérifié : la vraie carte, l'écran de démarrage et les notifications sur un téléphone ; les écrans de bail et de paiement remplis (les données de démonstration n'ont pas de bail) ; la page vitrine d'agence (seul le message d'accès refusé a été vu) ; le chargement de la police par Google Fonts, à confirmer avec `bun run build` dans `apps/web`.

## Reste à faire

1. **Reconstruire l'app Android** (`bun run android` dans `apps/mobile`) et la regarder sur un téléphone. Une mise à jour à distance ne change ni l'icône ni l'écran de démarrage.
2. **Relire puis committer.**

## À décider

- **Police sur mobile** : passer à Bricolage Grotesque demande d'embarquer la police et de revoir les styles de texte.
- **Photos** : celles du site et de l'app montrent des maisons nord-américaines. Prévoir des photos de Pointe-Noire.
- **Illustrations violettes** dans `apps/web/public/landing` (`home-illustration`, `benefit-*`, `icon-*`) : aucun écran ne les utilise. À supprimer ou à recolorer.
- **E-mails** : `EmailService` écrit seulement dans les journaux ; il n'y a pas encore de modèle à habiller.

## Défauts antérieurs, non corrigés

- Mise en demeure (`formal-notice-pdf.ts`) : « Nous.constatons » au lieu de « Nous constatons », et colonnes du tableau des impayés décalées.
- Mobile, erreurs de types : `absoluteFillObject` (`otp-verify.tsx`, `tour-360.tsx`) et `message` (`lib/auth.ts`).

## Avant de committer

- Quatorze fichiers de `apps/api` (tests, `seed.ts`, `ledger.processor.ts`, `mandates.service.ts`, `properties.service.ts`) étaient **déjà modifiés avant ce travail** et n'ont pas été touchés. Les committer à part.
- `apps/mobile/assets/ChatGPT Image 12 juil. 2026, 16_40_50.png` et `splash-icon - Copie.png` ont disparu du dossier pendant la séance. Aucun écran ne les utilise.
- `.tmp/controle.tgz` est un fichier de contrôle vide, ignoré par git : à supprimer.
- Fichiers ajoutés : `docs/brand/`, `apps/web/public/brand/`, `apps/web/components/brand-glyph.tsx`, `apps/web/components/landing/claustra-wall.tsx`, `apps/api/src/documents/brand-pdf.ts`, `apps/mobile/assets/notification-icon.png`.
