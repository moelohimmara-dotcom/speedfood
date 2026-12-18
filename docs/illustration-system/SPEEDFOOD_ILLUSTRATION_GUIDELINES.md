# Règles de dessin — Smart Food Discovery
- **Formats** : scène 240×180, vignette 96×96.
- **Contour** : 3 unités, extrémités et angles arrondis, couleur `trait`. Les traits posés sur le fond (vapeur, pieds de table, loupe) prennent `ligne`.
- **Couleurs** : aplats par rôle, sans dégradé ni filtre. Les aliments gardent leurs couleurs propres.
- **Profondeur** : superposition, une ombre au sol, un halo organique.
- **Personnes** : buste, visage en deux points et un sourire, trois carnations, coiffures variées ; pas de mains détaillées.
- **Ustensiles et aliments** : vus de dessus dans une assiette, ou de côté (bol, verre, marmite).
- **Métaphores** : un objet familier, une transformation qui dit la fonction.
- **Accessibilité** : décoratif, aucun texte dans le dessin, le sens ne dépend pas de la couleur seule.
- **Animation** : aucune dans la bibliothèque.
- **Honnêteté** : « prospective » = fonction qui n’existe pas ; ne pas l’afficher.
- **Usage** : `<Dessin nom="aucunResultat" />` (appli : `largeur` ; site : `taille`).
- **Ajouter un dessin** : dans packages/shared/src/illustrations/catalogue.ts avec les pièces d’elements.ts ; les tests contrôlent unicité, sécurité, poids et classement.

## Palette (clair → sombre)
- `trait` : #3D1F07 → #160A02
- `ligne` : #3D1F07 → #F3E9C4
- `surface` : #FFFDF7 → #EFE2C3
- `fond` : #EFE5CC → #3B200D
- `ombre` : #E6D9B8 → #C9B184
- `action` : #9B1315 → #C43A32
- `orange` : #DB5716 → #EA7434
- `mangue` : #E4A518 → #F0B734
- `vert` : #136B4B → #2F8F68
- `vertClair` : #4E9A62 → #63B27A
- `brun` : #7A3F14 → #8E4D1C
- `riz` : #FBF0CF → #F0DFAE
- `bois` : #B9782F → #B07430
- `peau1` : #C68642 → #CE9050
- `peau2` : #8D5524 → #99602F
- `peau3` : #5C3317 → #6E421F
- `cheveux` : #23120A → #160A02

Les teintes `vertClair`, `brun`, `riz`, `bois`, `peau1-3`, `cheveux` étendent la charte pour les aliments et les personnes ; elles restent dans ce registre.
