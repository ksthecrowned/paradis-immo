# Refonte visuelle : où reprendre

État au 1er janvier 2027. La charte « Claustra » est dans les commits `4a16407` et `95a561e` ; la refonte des écrans est dans `99d306a` ; le lot 2 est dans `ac5542a`, le lot 3 dans `c5c66ff`. Tout est en local sur `main` : **rien n'est poussé**.

## Où le travail s'est arrêté

Les lots 1 à 4 sont livrés. **Le lot 5 n'a pas commencé.** Pour reprendre :

1. **Regarder le résultat.** Relancer `pnpm --filter api prisma:seed-demo` : il ajoute les écritures de loyer, un compte et un reversement. Côté gérant : le groupe « Agence » du menu. Côté propriétaire : « Paiements, Reversements ». Côté administration : « Versements et relevés » et « Avis à modérer ».
2. **Faire les contrôles restants** de la section « Vérifié ».
3. **Commencer le lot 5**, décrit dans « Reste à faire ».

## Lot 4 : équipe, zones, avis, reversements et rapprochement

- **Agence** : `/agent/settings/team` (membres, rôles, suspension, retrait, invitations et nouveau lien), `/agent/settings/service-areas`, `/agent/reviews` (répondre, signaler).
- **Propriétaire** : solde disponible avec ce qui est retenu, demande de reversement, état de vérification du compte.
- **Administration** : `/admin/finances` (virements à faire, comptes à vérifier, relevés d'opérateurs) et `/admin/reviews`. Les pages d'argent demandent un code à 6 chiffres ; son activation se fait sur place.
- **Invitation** : la page garde l'invitation pendant la connexion ou la création du compte, permet de refuser et de changer de compte.
- **Reversements** : aucun virement automatique n'est branché. Hors simulation (`PAYOUT_SIMULATION`, par défaut `false` en production), une demande reste « En attente » jusqu'à ce que l'équipe finance vire et saisisse la référence.
- **Défauts corrigés dans l'API** : le reversement « mensuel » partait tous les jours ; un propriétaire pouvait voir et retirer le solde de tous les clients de son agence, et gérer ses comptes ; deux demandes simultanées pouvaient reverser la même somme ; relancer un échec pouvait payer deux fois ; les dépôts de garantie encore gardés étaient reversés ; tout reversement était marqué versé sans virement ; un relevé d'un opérateur signalait les paiements de l'autre comme manquants ; le secret du code à 6 chiffres venait d'un générateur prévisible ; un administrateur finance ne pouvait pas activer ce code, et le navigateur ne pouvait pas l'envoyer ; tout avis contenant « con » (« conforme », « contrat ») était retenu ; une agence masquait un avis en le signalant ; le numéro d'un client sans nom devenait public ; une invitation acceptée renvoyait vers une page inexistante.
- **Pas fait** : virement automatique (Airtel, MTN, banque), onglets Paiements, Remboursements, Litiges et Rapports de l'administration, logo et horaires de l'agence, QR code pour l'application d'authentification.

## Lot 3 : bail, états des lieux, séjours et avis

- **App** : signer le bail avec un code WhatsApp, donner congé et l'annuler, lire et signer un état des lieux, ajouter une réserve, accepter ou contester une retenue sur le dépôt, contester un paiement et lire la réponse, voir les consignes d'arrivée d'un séjour, noter l'agence.
- **Site** : `/agent/inspections/[id]` et `/owner/inspections/[id]` (pièce par pièce, avec photos), cartes « États des lieux » et « Dépôt de garantie » dans le bail, `/agent/portfolio/[id]/stay` et `/owner/properties/[id]/stay` pour les réglages d'un séjour.
- **Règles retenues** : l'agence signe l'état des lieux en premier, le locataire ensuite, puis plus rien ne change. Le locataire a 15 jours pour répondre à une retenue. Seule la partie qui a donné congé peut l'annuler, et plus une fois le dépôt soldé. La clôture garde les loyers impayés.
- **Défauts corrigés dans l'API** : une pénalité de retard était facturée deux fois au locataire ; il pouvait modifier l'état des lieux signé par l'agence ; le dépôt à rendre était calculé sur le montant prévu et non versé, et sa remise ne pouvait jamais être confirmée ; une retenue pouvait être imposée sans délai de réponse ; l'agence n'était pas prévenue d'un congé ; chaque partie pouvait annuler le congé de l'autre ; clôturer un bail effaçait les loyers impayés ; les réglages d'un séjour étaient toujours refusés et l'hôte pouvait fixer la commission de la plateforme ; les clients d'un bien sous mandat ne pouvaient pas noter l'agence.
- **Défauts corrigés dans l'app** : après un congé, le logement disparaissait de « Mes locations » ; le solde d'un loyer payé en partie ne pouvait pas être réglé.
- **Pas fait** : photos ajoutées depuis l'app, signature de l'état des lieux par code, PDF de l'état des lieux, changement de dates d'un séjour, calendrier et iCal. L'envoi réel de photos vers le stockage n'a pas été essayé.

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
| Lot 4 | Parcours joués dans un navigateur : invitation, création du compte, acceptation, départ, retrait, zones, réponse et signalement d'un avis, modération, demande de reversement, confirmation du virement, vérification d'un compte, import d'un relevé. API : 797 tests réussis sur 798, même échec que le lot 2. Mobile : 132 sur 132 |
| Lot 3 | Parcours joués dans un navigateur : congé donné et annulé, état des lieux rempli, signé et réservé, retenue contestée, dépôt soldé et rendu, contestation de paiement et réponse, réglages d'un séjour puis consignes d'arrivée, avis, signature d'un bail par code. API : 793 tests réussis sur 794, même échec que le lot 2. Mobile : 131 sur 132, même échec de fuseau horaire |
| Lot 2 | Parcours complet joué dans un navigateur : message, réponse, offre, transmission, contre-offre, acceptation, compromis, annulation. API : 787 tests réussis sur 788 ; l'échec vient du dossier `scripts` absent de la copie |
| Web | Build réussi, types et lint sans erreur. Pages principales regardées en clair, en sombre et en largeur téléphone. Rappel, confirmation de visite et relance testés jusqu'à l'API |
| Mobile | Types sans erreur hors fichiers de test. Écrans principaux regardés dans un navigateur, en clair et en sombre. Tests : 125 réussis sur 126 ; l'échec (`activity.test.ts`) vient du fuseau horaire attendu par le test |
| API | Types sans erreur ; tests des impayés réussis |

**Non vérifié** : un vrai téléphone, la vraie carte, l'écran de démarrage, l'envoi réel des messages, le chargement d'Instrument Sans par Google Fonts (à confirmer avec `bun run build` dans `apps/web`).

## Reste à faire

Ordre proposé, pas encore validé. L'API existe déjà pour ces fonctions ; vérifier chaque spec et chaque endpoint avant de créer l'écran.

| Lot | Écrans à créer | Point de départ |
|---|---|---|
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
