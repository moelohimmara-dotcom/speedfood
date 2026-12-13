# Application mobile : audit du mode sombre

Paquet 3.1.33 (code 136), émulateur Android 15, visiteur sans compte, catalogue de production en lecture. Aucune commande, aucun compte. Aucune correction.

## Constat principal
Le mode sombre **n'est pas proposé au public** : le réglage « Apparence » est réservé à un pilote (plusieurs appuis sur le numéro de version), « tant que tous les écrans ne sont pas migrés au thème ». Par défaut l'application reste claire, même si le téléphone est en sombre.

Dans le code, 47 fichiers importent des couleurs claires fixes (`design/tokens`) et 29 sont liés au thème (certains des 47 ne sont pas montés en production).

## Ce qui fonctionne
Accueil, recherche, budget, menu d'un restaurant, compte, réglages ; choix gardé après redémarrage ; « Système » suit Android en direct.

## Anomalies (visibles seulement par le pilote)

| ID | Gravité | Anomalie |
|---|---|---|
| SF-DM-M01 | P2 | « Mon panier » reste clair (vu panier vide) |
| SF-DM-M02 | P2 | « Commandes de cet appareil » illisible (sombre sur sombre) |
| SF-DM-M03 | P2 | « Aide et contact » reste clair ; heure et batterie invisibles |
| SF-DM-M04 | P2 | Détail d'un plat entièrement clair |
| SF-DM-M05 | P3 | Bouton favori clair sur la fiche |
| SF-DM-M06 | P3 | Visite guidée à couleurs fixes (lu dans le code, non revu en sombre) |
| SF-DM-M07 | P3 | Aperçu d'apparence : « Ajouter au panier » coupé |
| SF-DM-M08 | P3 | Interrupteur « Réduire les animations » peu visible |
| SF-DM-M09 | P3 | Icône d'actualisation coupée au bord dans « Mes commandes » |

Ces P2 deviendraient bloquantes si le mode sombre était ouvert au public.

## À vérifier sur un téléphone
Le menu d'un restaurant (33 plats) a mis plus de 30 secondes à s'afficher sur l'émulateur alors que l'API répond en 0,2 seconde.

## NON TESTÉ
Espaces connectés (client, restaurateur, livreur, équipe), passage de commande, suivi, panier rempli, lecteur d'écran, grande taille de texte, téléphone réel, iPhone.

Captures hors dépôt : `audit-mode-sombre-captures\mobile`.

## Correction (non vérifiée à l'écran)

36 écrans et composants sont passés des couleurs fixes au thème (`feuille(c => …)`, `useCouleurs()`), ce qui vise SF-DM-M01 à M05. Restent fixes, volontairement : les dessins de marque et les écrans du démonstrateur non montés.

Vérifié : types, 1333 tests (dont `theme-migration`, qui échouait avant), construction du paquet JavaScript Android.
**Non vérifié** : aucun écran n'a été revu sur appareil après la migration ; il faut une version d'essai (branche `candidat-*`).
SF-DM-M06 à M09 restent ouvertes. La visite guidée d'arrivée (dessins) n'est pas migrée. Le réglage reste réservé au pilote.
