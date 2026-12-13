# Rapport d'audit

Méthode : Microsoft Edge sans interface, piloté par les outils du dossier `outils/`. Mesure du contraste des textes, des surfaces claires, du contour des champs, des débordements et des erreurs. Tailles de téléphone simulées, aucun appareil réel.

| Mesure (groupes distincts) | Avant | Après |
|---|---|---|
| Textes sous le seuil, sombre | 44 | 2 (étoiles) |
| Textes sous le seuil, clair | 3 | 3 (inchangés) |
| Champs peu visibles, sombre | 16 | 1 (curseur de l'éditeur de design) |
| Champs peu visibles, clair (relevés) | 16 | 16 (inchangés) |
| Débordements horizontaux | 0 | 0 |
| Erreur React 418 sur `/livreur` | oui | non |

Surfaces claires restantes en sombre : puces et liens actifs (texte foncé, lisibles), QR code, affiche imprimable, carte de table et aperçu de page. Elles sont voulues.
