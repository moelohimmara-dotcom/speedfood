# État du projet Speedfood

Mise à jour : 14 décembre 2026. Référence : `master` `cc953b71`.

Résumé de reprise. Il ne remplace pas `STATUT-PROJET.md` ni les passations datées.

## En production
- Site, API et application Android 3.1.35 (code 138).
- Le catalogue est entièrement de démonstration et signalé comme tel : sans avis, sans confirmation datée, commande refusée.
- « Nouveau design » du site actif sur la base de test.

## Lot 1 « réservation sans commande » (branche `reservation/lot-1-sans-commande`)
- La commande en ligne et la livraison sont refusées par le serveur et retirées du site ; interrupteur `commande_en_ligne` (coupé) pour revenir en arrière.
- Coordonnées des réservations échues effacées automatiquement, mêmes durées que les commandes.
- Migrations `20261214090000` et `20261214100000`, à appliquer en production avant le site.
- L'application Android installée garde ses écrans de commande : le serveur les refuse.
- Non essayés : consoles restaurateur et livreur connectées, application mobile.

## Vérifié le 14 décembre 2026
- Tests API, site, types et cloisonnement (919 contrôles).
- Parcours visiteur sur le site d'essai : accueil, liste, recherche, fiche, panier, jusqu'à la demande de connexion.
- Avis de sécurité Supabase (production) : aucune erreur ; des avertissements restent à relire lors de la revue indépendante.

## Non revérifié
Parcours connectés (envoi de commande, suivi, consoles restaurateur, équipe et livreur, notifications).

## À traiter avant de recevoir de vrais clients
- Revue indépendante (voir `cadrage/PROCEDURE-SECURITE.md`, section 7).
- Mises à jour de dépendances signalées par `npm audit`.

## Prochaines priorités
1. Essais connectés (client, restaurateur).
2. Lot 2 : précommande des plats avec la réservation.
3. De vrais restaurants, avec menus et prix relevés sur place.
