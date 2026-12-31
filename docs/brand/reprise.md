# Refonte visuelle : où reprendre

État au 31 décembre 2026. La charte « Claustra » est dans les commits `4a16407` et `95a561e` ; la refonte des écrans est dans `99d306a`. Tout est en local sur `main` : **rien n'est poussé**.

## Où le travail s'est arrêté

Les lots 1 (refonte visuelle) et 2 (messagerie et offres d'achat) sont livrés. **Le lot 3 n'a pas commencé.** Pour reprendre :

1. **Regarder le résultat.** `pnpm --filter api prisma:seed-demo` ajoute aussi deux conversations et une offre. Dans l'app : l'icône de messages en haut de l'accueil, puis une annonce en vente. Sur le site : « Messages » et « Vente, Offres ».
2. **Faire les contrôles restants** de la section « Vérifié ».
3. **Commencer le lot 3**, décrit dans « Reste à faire ».

## Lot 2 : messagerie et offres d'achat

- **App** : liste des messages, conversation avec accusé « Lu », suppression sous 5 minutes. Bouton « Écrire » sur l'annonce, la visite, le bail, le séjour et l'achat. Faire une offre, suivre la négociation, accepter, refuser, proposer un autre prix, retirer, renoncer.
- **Site** : boîte partagée `/agent/inbox` et `/owner/inbox`, compteur dans la barre du haut, `/agent/sales/offers` et `/owner/sales/offers`, offres dans « À traiter », compromis préparé depuis l'offre acceptée.
- **Règles retenues** : sous mandat, l'agence accepte seule au-dessus du prix minimum du mandat ; en dessous, ou sans minimum fixé, elle transmet au propriétaire. Une seule offre en cours par acheteur et par bien.
- **Défauts corrigés dans l'API** : le vendeur pouvait accepter sa propre contre-offre à la place de l'acheteur ; un numéro masqué partait quand même en clair et les prix étaient masqués comme des numéros ; le client n'était pas prévenu d'une réponse ; les notifications d'offre allaient à la mauvaise personne ; l'échéancier du compromis perdait l'acompte et des francs d'arrondi ; une vente annulée bloquait le bien pour toujours.
- **Pas fait** : pièces jointes, temps réel (relecture toutes les 5 secondes), relance WhatsApp après 30 minutes, réponses rapides, assignation, signalement et blocage. La conversation « Support » existe dans l'API, mais personne ne peut y répondre : elle n'est pas proposée dans l'app.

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
| Lot 2 | Parcours complet joué dans un navigateur : message, réponse, offre, transmission, contre-offre, acceptation, compromis, annulation. API : 787 tests réussis sur 788 ; l'échec vient du dossier `scripts` absent de la copie |
| Web | Build réussi, types et lint sans erreur. Pages principales regardées en clair, en sombre et en largeur téléphone. Rappel, confirmation de visite et relance testés jusqu'à l'API |
| Mobile | Types sans erreur hors fichiers de test. Écrans principaux regardés dans un navigateur, en clair et en sombre. Tests : 125 réussis sur 126 ; l'échec (`activity.test.ts`) vient du fuseau horaire attendu par le test |
| API | Types sans erreur ; tests des impayés réussis |

**Non vérifié** : un vrai téléphone, la vraie carte, l'écran de démarrage, l'envoi réel des messages, le chargement d'Instrument Sans par Google Fonts (à confirmer avec `bun run build` dans `apps/web`).

## Reste à faire

Ordre proposé, pas encore validé. L'API existe déjà pour ces fonctions ; vérifier chaque spec et chaque endpoint avant de créer l'écran.

| Lot | Écrans à créer | Point de départ |
|---|---|---|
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
