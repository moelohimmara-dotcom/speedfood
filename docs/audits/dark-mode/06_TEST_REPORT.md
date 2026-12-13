# Rapport de tests

| Contrôle | Résultat après correction |
|---|---|
| Types | OK |
| Tests web (dont `theme-sombre`) | OK |
| Tests API | 998 / 0 |
| Tests mobile | 1332 / 0 |
| Lint web | 0 erreur, 35 avertissements antérieurs |
| Construction du site | OK |
| Persistance du thème (`theme-persistance.mjs`) | 12 / 12 |
| Largeurs 375, 430, 768, 1920, 2560 (19 pages publiques) | 95 vues, 0 débordement |
| Clavier (19 pages publiques) | 283 arrêts, tous avec un indicateur |
| Commande en sombre, mobile (`parcours-sombre.mjs`) | fiche, panier, commande, suivi ; commande d'essai SF-P6VXN ; 0 erreur |

`theme-sombre` échouait sur ses huit premiers points avant correction. Il vérifie le code des règles, pas le rendu.
Le parcours sort en code 1 à cause des étoiles à 4,43:1, non retenues (voir 04).

## NON TESTÉ
Firefox, Safari/WebKit, appareils réels, lecteur d'écran, taille des cibles tactiles, réduction des animations, contraste de l'indicateur de focus, survols et fenêtres modales, performance, parcours restaurateur et livreur de bout en bout, déconnexion puis reconnexion avec un thème choisi.
