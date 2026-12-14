# État du projet Speedfood

Mise à jour : 14 décembre 2026. Référence : `master` `cc953b71`.

Résumé de reprise. Il ne remplace pas `STATUT-PROJET.md` ni les passations datées.

## En production
- Site, API et application Android 3.1.35 (code 138).
- Le catalogue est entièrement de démonstration et signalé comme tel : sans avis, sans confirmation datée, commande refusée.
- « Nouveau design » du site actif sur la base de test.

## Préparé, non publié (branche `verite/fin-etape-1`)
- Une démonstration ne figure plus dans « Accepte les commandes ».
- La fiche du site dit qu'un restaurant est fictif, même quand de vrais restaurants sont présents.
- La réservation de table est refusée pour un restaurant de démonstration.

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
1. Publier la branche ci-dessus.
2. Essais connectés.
3. Étape 2 : de vrais restaurants, avec menus et prix relevés sur place.
