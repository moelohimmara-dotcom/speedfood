# Contrôle qualité (18/12/2026)
## Vérifié
- Galerie des 99 dessins en clair et sombre, et six dessins à 32, 48, 64, 96, 128, 256 px.
- Site local : accueil (catégories) et recherche vide à 390 px ; recherche à 320 et 1440 px sans débordement ; thème sombre.
- Tests de l’application, tests unitaires du site, types des deux, paquet Android (expo export).
- Poids : 2529 octets au plus par dessin, sous le budget de 15 Ko.

## Défauts trouvés et corrigés
Titre en double ; loupe chevauchant l’assiette ; toque sur le calendrier ; dessins de catégories débordant sur le libellé.

## Non vérifié
- Aucun rendu sur téléphone ou émulateur (seul l’assemblage Android l’est).
- Pages connectées (réservations, consoles) non vues à l’écran.
- 360, 430, 768, 1366, 1920 px non contrôlés un à un ; 512 px non contrôlé.
- Contrastes non mesurés ; pas de test utilisateur.

## Note d’ensemble (auto-évaluation)
83/100, sous l’objectif de 90. Faiblesses : balance et scènes à plusieurs personnes peu lisibles sous 96 px ; loupe peu naturelle ; visages très simples ; plats locaux à valider ; poisson, poulet et fonio proches en petit.
