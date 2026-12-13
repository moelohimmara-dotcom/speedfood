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

## Correction et revérification

36 écrans et composants sont passés des couleurs fixes au thème (`feuille(c => …)`, `useCouleurs()`). Les dessins de marque et les écrans du démonstrateur non montés restent fixes, volontairement.

Vérifié : types, 1333 tests (dont `theme-migration`, qui échouait avant), puis version d'essai construite par GitHub (branche `candidat-theme-sombre`, commit 743587a2) et installée sur l'émulateur, en visiteur.

| Défaut | Après correction |
|---|---|
| SF-DM-M01 Mon panier (vide) | Corrigé, vu en sombre et en clair |
| SF-DM-M02 Commandes de cet appareil | Corrigé, vu en sombre et en clair |
| SF-DM-M03 Aide et contact, barre d'état | Corrigé, vu en sombre et en clair |
| SF-DM-M04 Détail d'un plat | Corrigé, vu en sombre |
| SF-DM-M05 Bouton favori | Corrigé, vu en sombre |

Toujours ouverts à cette étape : M06, M07, M08 et M09 (M07 et M09 corrigés depuis, voir plus bas).
**Non testé** : espaces connectés, panier rempli, commande, suivi, lecteur d'écran, grand texte, vrai téléphone, iPhone. Le réglage reste réservé au pilote.

## M09 corrigé, M07 toujours ouvert

M09 : le titre « Commandes de cet appareil » ne rétrécissait pas et poussait l'icône hors de l'écran (`flexShrink: 1`). Vu corrigé sur la version d'essai (commit 1894a23f), en clair.

M07 : `textBreakStrategy="simple"` essayé puis **retiré** : « Ajouter au » restait coupé et « Appliquer » s'affichait « Applique ». Mesuré : la zone de texte (350 px pour « Ajouter au panier ») est plus étroite que le texte dessiné. Cause non établie ; pistes à vérifier : mesure en graisse normale et dessin en gras, ou rendu du texte propre à Android 15.

## M07 : corrigé

Cause : à 440 ppp, la largeur exacte du libellé (350 px, égale à la police grasse) perd une fraction à l'affichage et le dernier mot passe à la ligne. Vérifié sur l'émulateur avec la même application : coupé à 440 ppp, entier à 400, 420 et 480.
Correctif : une fois mesuré, le libellé d'un bouton reçoit 1 à 2 dp de marge (`design/Composants.tsx`). Types et 1335 tests verts. Vu sur la version d'essai (commit 99ff6dee) : « Ajouter au panier » entier à 400, 420, 440 et 480 ppp ; panier, commandes et aide revus à 440 ppp, en clair. Non testé sur un vrai téléphone.
