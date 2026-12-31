# Refonte visuelle : où reprendre

État au 31 décembre 2026. La charte « Claustra » est dans les commits `4a16407` et `95a561e` ; la refonte des écrans est dans le commit suivant, avec ce document. Tout est en local sur `main` : **rien n'est poussé**.

## Où le travail s'est arrêté

Le lot 1, la refonte visuelle, est livré. Le travail sur les écrans manquants n'a pas commencé. Pour reprendre :

1. **Regarder le résultat.** `pnpm --filter api prisma:seed-demo` remplit les écrans, puis lancer l'API, le site et l'app. Comparer avec les [maquettes](maquettes/README.md).
2. **Faire les contrôles restants** de la section « Vérifié » : construction du site sur cette machine et app sur un téléphone.
3. **Commencer le lot 2**, décrit dans « Reste à faire ».

## Fait

- **Maquettes de référence** : [maquettes/](maquettes/README.md), dix écrans cliquables.
- **Application mobile** : fond nuit par défaut, thème clair conservé, police Instrument Sans, barre d'onglets flottante. Bienvenue, accueil, filtres, fiche d'un bien, réservation de visite, logement du locataire et paiement suivent les maquettes. Écran d'aide ajouté. Les autres écrans prennent les nouvelles couleurs et formes sans avoir eu de maquette.
- **Espace agence et propriétaire** : page « Aujourd'hui » avec les actions à traiter, liste des biens avec aperçu, dossier de bail avec les mois payés et une relance modifiable, suivi des demandes de maintenance, écrans vides et pages d'erreur.
- **Données de démonstration** : `prisma:seed-demo` dans `apps/api` ajoute un bail en cours, des paiements, des visites et des demandes de maintenance. Développement seulement.

## Défauts corrigés au passage

- Les loyers déjà payés comptaient comme en retard et pouvaient entrer dans une mise en demeure.
- Mise en demeure : « Nous.constatons » et colonnes du tableau décalées.
- Web : le changement d'état d'une demande de maintenance échouait.
- Mobile : l'onglet Paiements échouait toujours ; la recherche se relançait sans fin quand les paramètres n'avaient pas changé ; le thème choisi n'était pas appliqué au démarrage.
- Rappels de visite sans texte dans les notifications.

## Vérifié, sur une copie hors du dépôt

| Partie | Résultat |
|---|---|
| Web | Build réussi, types et lint sans erreur. Pages principales regardées en clair, en sombre et en largeur téléphone. Rappel, confirmation de visite et relance testés jusqu'à l'API |
| Mobile | Types sans erreur hors fichiers de test. Écrans principaux regardés dans un navigateur, en clair et en sombre. Tests : 125 réussis sur 126 ; l'échec (`activity.test.ts`) vient du fuseau horaire attendu par le test |
| API | Types sans erreur ; tests des impayés réussis |

**Non vérifié** : un vrai téléphone, la vraie carte, l'écran de démarrage, l'envoi réel des messages, le chargement d'Instrument Sans par Google Fonts (à confirmer avec `bun run build` dans `apps/web`).

## Reste à faire

Ordre proposé, pas encore validé. L'API existe déjà pour ces fonctions ; vérifier chaque spec et chaque endpoint avant de créer l'écran.

| Lot | Écrans à créer | Point de départ |
|---|---|---|
| 2 | **Messagerie** : liste des conversations, fil, compteur de non-lus, sur mobile et dans l'espace agence | [Spec 10](../specs/10-messagerie.md), `apps/api/src/messaging` : `conversations`, `conversations/managed`, `conversations/unread-count` |
| 2 | **Offres d'achat** : faire une offre et la suivre sur mobile ; accepter, refuser ou négocier côté agence et propriétaire | [Spec 08](../specs/08-vente.md), `apps/api/src/sales/sale-offers.controller.ts` : `properties/:id/offers`, `sales/offers` |
| 3 | États des lieux ; sur mobile, signature et résiliation du bail, dépôt de garantie, litiges | [Spec 04](../specs/04-bail-caution-etats-des-lieux.md), `apps/api/src/leases`, `apps/api/src/deposits` |
| 3 | Réglages d'arrivée et de départ des séjours, avis | [Spec 07](../specs/07-sejours-courte-duree.md) |
| 4 | Membres de l'équipe, invitations, zones de service | [Spec 02](../specs/02-organisations-equipes.md), `apps/api/src/organizations` |
| 4 | Versements et rapprochement côté administration | [Spec 05](../specs/05-paiements-remboursements-reversements.md), `apps/api/src/payouts` |
| 5 | Vérification d'identité, double authentification, appareils connectés, changement de numéro | [Spec 01](../specs/01-compte-securite-conformite.md) |

Hors lots : remplacer les photos de démonstration, petites et nord-américaines, par des photos de Pointe-Noire.

### Pour qu'un nouvel écran ressemble aux autres

- Web : partir de `PageHeader`, `Card`, `ListDataTable`, `StatusBadge` et `EmptyState` dans `components/dashboard`. Bouton principal en `bg-action`.
- Mobile : `Text`, `ScreenHeader`, `Backdrop`, `SegmentTabs` et `CircleIconButton` dans `components/ui` ; `useTabBarSpace` pour ne rien cacher sous la barre flottante.
- Couleurs et polices : [charte.md](charte.md).

## À décider

- Un mandat créé par l'agence devient actif sans accord du propriétaire si celui-ci a déjà un compte.
- Les paiements restent simulés sans les accès Airtel et MTN ; les e-mails sont seulement écrits dans les journaux.
- Illustrations violettes de `apps/web/public/landing` : aucun écran ne les utilise.
