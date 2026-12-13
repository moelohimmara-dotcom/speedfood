# Suivi des anomalies

P0 : aucune. Environnement : Edge, site d'essai.

| ID | Gravité | Anomalie et lieu | Cause | État |
|---|---|---|---|---|
| SF-DM-001 | P1 | Barre latérale et tiroir des consoles illisibles (crème sur crème) | `--encre` sert de fond et devient crème en sombre | Corrigé |
| SF-DM-002 | P1 | `/livreur` repasse en clair | Erreur d'hydratation : `navigator` lu au rendu serveur | Corrigé |
| SF-DM-003 | P1 | Pages d'information : texte foncé sur fond foncé (1,05:1) | Encre forcée pour des blocs jaunes devenus foncés sous l'habillage | Corrigé |
| SF-DM-004 | P2 | Contour des champs à 1,4–1,8:1 | `--bordure`, décorative, utilisée pour les champs | Corrigé |
| SF-DM-005 | P2 | Textes d'exemple à 2,4–4,1:1 | Gris par défaut du navigateur | Corrigé |
| SF-DM-006 | P1 | « Supprimer mon compte » à 1,22:1 | Fond `#fff` fixe | Corrigé |
| SF-DM-007 | P2 | Pastilles et cartes de quartier peu lisibles | Texte blanc sur action claire | Corrigé |
| SF-DM-008 | P2 | Surfaces jaunes restantes, texte crème | Cas oubliés | Corrigé |
| SF-DM-009 | P2 | En-tête mobile et nom du tiroir illisibles (tiroir : aussi en clair) | Encre héritée de l'en-tête | Corrigé |
| SF-DM-010 | P2 | Changement de thème de l'appareil ignoré pendant la visite | Aucun écouteur hors page de réglage | Corrigé |
| SF-DM-011 | P3 | Étoiles vides d'un avis à 1,59:1 (sombre) | Couleur de bordure | Ouvert |
| SF-DM-012 | P3 | Exemple de recherche de `/restaurants` à 4,08:1 (clair) | Antérieur | Ouvert |
| SF-DM-013 | P3 | Étoiles d'avis à 2,59 et 1,33:1 (clair) | Antérieur | Ouvert |
| SF-DM-014 | P3 | Curseur `dj-pinceau` peu visible (sombre) | Contour discret | Ouvert |

Les 4,43:1 des étoiles de la fiche restaurant dépassent le seuil des symboles graphiques (3:1) : non retenu.
