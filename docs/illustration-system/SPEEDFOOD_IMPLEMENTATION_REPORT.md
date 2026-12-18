# Mise en œuvre
- **Source unique** : packages/shared/src/illustrations (99 dessins, 8 familles) + raccords apps/web/src/lib/illustrations.
- **Affichage** : apps/mobile/src/design/Dessin.tsx ; apps/web/src/components/illustrations/Dessin.tsx + app/dessins.css.
- **Intégrés (30)** : offresDuJour, catGuineenne, catGrillades, catFastFood, catPetitDejeuner, catAfrique, catMonde, catPatisseries, catBoissons, catTraiteur, respecterBudget, reserverTable, choisirDate, reservationConfirmee, reservationAnnulee, aucunResultat, aucunHistorique, aucuneReservation, aucunRestaurantProche, erreurServeur, panierVide, donneesIndisponibles, bienvenue, preferences, creerCompte, connexion, donnerAvis, ajouterRestaurant, presenterMenu, gererReservations.
- **Prêts, non affichés (57)** et **prospectifs (12)** : voir [galerie.html](galerie.html) et l’inventaire JSON.
- **Familles** : Accueil et découverte 10 · Catégories culinaires 22 · Comparaison et économies 10 · Restaurants et réservations 12 · États vides et erreurs 15 · Accueil du nouvel utilisateur et compte 12 · Campagnes 10 · Espace professionnel 8.
- Aucune règle métier, API, base de données ou authentification modifiée. Rien publié.

## Reste à faire
Voir sur téléphone ; valider les plats ; brancher les dessins « prêts » (compte, favoris, localisation, notifications, professionnel) ; décider du sort d’IllustrationPlat et IllustrationSujet ; illustrations de campagne seulement quand les campagnes existeront.
