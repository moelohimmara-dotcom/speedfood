# Audit visuel (18/12/2026, avant intervention)
Design system réel : charte « Deep Flame » (apps/mobile/src/design/tokens.ts, apparence.ts), polices Unbounded et Figtree, thèmes clair et sombre.

| Écran | Visuel actuel | Problème | Action | Priorité |
|---|---|---|---|---|
| Visite guidée (appli) | 4 scènes animées redessinées ce jour | aucun | à conserver | — |
| Recherche sans résultat (site, appli) | icône ou texte seul | peu parlant | remplacé | haute |
| Écrans vides des consoles (site) | icône de 24 px | uniforme | remplacé selon le sujet (« rien à traiter » gardé) | moyenne |
| Catégories (site, appli) | icônes Lucide ; photos en production | pas de saveur sans photo | dessin quand il n’y a pas de photo | haute |
| Réservations vides et statut (site, appli) | texte seul | pas de repère | créé | haute |
| Panier vide, page introuvable, quartiers (site) | grands vecteurs du site | cohérents | à conserver ; à harmoniser plus tard | basse |
| Illustrations de restaurants et de plats du site (components/illustrations/Illustration.tsx) | générateur paramétrable | autre style | à conserver (fonction distincte) | — |
| IllustrationPlat, IllustrationSujet (appli, site) | anciens dessins, surtout écrans de démonstration | double système | à archiver après vérification des dépendances | basse |

## Constats hors illustrations (non corrigés)
- La recherche du site affiche encore « Livrer à » : trace de l’ancienne vision.
- Le site en ligne annonce des restaurants, menus et prix de démonstration.
