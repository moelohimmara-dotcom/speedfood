# Registre — Prompt maître Speedfood (Direction Mangue)

Révision de départ : `6c7017b5` (origin/master, 30 novembre 2026). Versions constatées : site et API en
ligne annoncent l’application mobile **3.1.27 (code 130)** ; émulateur `speedfood-essai` :
`com.speedfood.mobile` **3.1.28 (code 131)** installée. Dépôt principal local toujours avec son arbre
vidé non commité : tout le travail passe par des worktrees dédiés, jamais par cet arbre.

## LOT 1 · P0

### AND-01 · Démarrage — clos sans modification
- Priorité P0, écran : démarrage Android, appareil : émulateur speedfood-essai (x86_64), paquet
  `com.speedfood.mobile` 3.1.28 (code 131).
- Reproduction : trois lancements à froid (`am start -W`) : processus vivant à chaque fois, deux
  « Status: ok » (9,1 s puis 6,5 s), aucun `FATAL EXCEPTION`, aucun `SoLoaderDSONotFoundError`
  dans le logcat (seules les inscriptions normales des bibliothèques React Native).
- Preuve : capture de l’accueil après démarrage (recherche « Qu’est-ce que vous cherchez ? »,
  restaurants ouverts), 28 novembre 2026.
- Cause : le crash reproduit sur la 3.1.18 ne se reproduit pas sur la version installée actuelle.
- Correction : aucune. Test : démarrages répétés consignés ici. Résultat : clos.

### SF-01 · Retour à la commande après connexion — déjà rétabli, clos sans modification
- Priorité P0, écran : panier → commande → inscription/connexion client (site).
- Constat sur le code actuel : la destination `suite` est conservée de bout en bout —
  `avecSuite` et `estCheminInterneSur` (`apps/web/src/lib/auth/redirection.ts`), lien « Créer un
  compte » du récapitulatif (`CommandeClient.tsx`), liens « Connexion client » de `/entrer` et
  `/connexion` avec `suite`, retour après inscription, connexion réussie ou erreur
  (`apps/web/src/lib/auth/actions.ts`, `mfa.ts`, pages `verification` et `questions`), garde
  anti-redirection-ouverte conservée.
- Preuve en ligne : `GET /entrer?suite=%2Fcommande` contient 6 occurrences de `suite=%2Fcommande`,
  `GET /connexion?role=client&suite=%2Fcommande` en contient 4 (28 novembre 2026).
- Suites : unitaires web à 0 échec, typage à 0, cloisonnement 868 contrôles.
- Correction : aucune. Résultat : clos.

## LOT 2 · Design système Mangue — fond et thèmes livrés, migration des composants à poursuivre

- Fond Mangue `#FFF8E7` partout : `--creme` (globals.css), jeton semé `couleur.creme` mis à jour
  en base par le rôle de service (la garde `trg_garde_jetons_design` refuse toute autre voie),
  migration `20261128170000_fond_mangue.sql` (garde suspendue puis rétablie, vérification finale en
  transaction), repli `jetons-lecture.ts`, fond mobile `tokens.ts`.
- Thèmes web : Clair, Sombre (Braise `#251C19`/`#342621`/`#FFF6ED`, action `#FF8D7C`), Système
  (suivi vivant de l'appareil) et Personnalisé (accents de la palette fermée, clair seulement).
  Sélecteur dans l'en-tête : aperçu immédiat sans écriture, Appliquer garde sur l'appareil,
  Annuler et Échap restaurent, Réinitialiser revient à Système. Aucun remontage : seuls
  `data-theme`/`data-accent` changent. Sélecteurs `:root[data-…]` pour que le style des jetons
  injecté après les feuilles n'écrase jamais le thème (bloquant de la relecture, corrigé).
- Contrastes sombres revérifiés par le calcul : liens et focus clairs sur fond sombre, états
  succès/danger/avertissement redéfinis en sombre, dégradé d'action assez sombre pour son texte blanc.
- Preuves : test maintenu `theme.test.mts` (modes, accents fermés, système, stockage refusé),
  unitaires web à 0 échec, cloisonnement 868, mobile 1297/1297, typages à 0.
- Reste du lot 2 (à poursuivre) : déclinaison du thème dans l'application Android (les composants
  consomment encore la palette statique) et migration par lots des composants web restants vers les
  états communs quand un écran le demande, sans refonte gratuite.

## LOT 3 · Site public SF-02 à SF-12 — corrections livrées dans ce worktree

- SF-02 : champ de recherche par article partagé (`ChampRechercheArticle`) entre l'accueil et la
  page de résultats, même libellé et même borne de saisie.
- SF-03 : le moteur signale sa troncature (`tronque`, une ligne surnuméraire distingue la borne
  exacte du dépassement) et l'écran l'annonce au lieu de prétendre à l'exhaustivité.
- SF-04 : chaque offre porte `?retour=` (adresse complète de la recherche, gardée par
  `estCheminInterneSur`), la fiche affiche « Retour aux résultats », et le défilement de la liste
  est restauré au retour (`DefilementRecherche`, position notée même en cas de départ rapide,
  jamais réécrite après restauration).
- SF-05 : Kipé de Ratoma ouvre sa commune et porte « Quartier pilote » ; l'annuaire distingue
  restaurants référencés, ouverts aux commandes et livreurs déclarés ici (`lireCouvertureLivraison`,
  union des zones de quartier et des zones de commune entière, sans double comptage).
- SF-06 : déjà satisfait (budget conservé au toucher par l'URL, « Retirer le budget », prix du plat
  et frais connus distingués) — aucun changement.
- SF-07 : quand la barre flottante du panier est visible, l'onglet Panier du bas devient un repère
  non cliquable « Panier ci-dessus » ; un seul lien vers le panier à la fois.
- SF-08 : carte « Je suis livreur » dans Mon compte (destinations réelles : aide pour devenir
  livreur, /livreur pour le poste), nouveau symbole d'audience livreur.
- SF-09 : aide ouverte par « Comment fonctionne la recherche ? » (globale avant le quartier) ;
  confidentialité réécrite : compte ou visiteur, repère, code promo, statuts distingués
  (article confirmé, restaurant ouvert, livraison, retrait), sommaire ancré, date du 28 novembre 2026.
- SF-10 : déjà satisfait (motifs alignés carte, lien direct, historique, « Contribuer ») — aucun changement.
- SF-11 : étapes des restaurateurs alignées sur les trois étapes et le rappel sous 48 heures de
  l'inscription (« L'équipe vous rappelle, puis crée votre fiche avec vous »).
- SF-12 : téléchargement, version et taille remontés en tête de /installer avec retour au site ;
  étapes du guide au clavier (flèches, Début/Fin, tabulation tournante, rotation arrêtée au focus) ;
  recherche locale dans les crédits photos (plat, auteur, licence).
- Preuves : unitaires web à 0 échec, cloisonnement 868, mobile 1297/1297, API 973/973, typages à 0.

## LOT 4 · Android AND-02 à AND-05 — état constaté et complément livré

- AND-02 : déjà en place dans la version actuelle (logo dès l'écran natif, parcours d'accueil
  par-dessus le catalogue monté, contexte restauré) — constaté au lot 1 sur la 3.1.28, aucun changement.
- AND-03 : déjà satisfait, textes au mot près (`parcours-accueil.ts`, révision du 29/11/2026) :
  « Passer », « Précédent », progression annoncée, « Explorer les plats » au premier lancement,
  « Terminer la visite » en relecture, lien restaurateur ou livreur — aucun changement.
- AND-04 : déjà satisfait : recherche globale par article avec réponses périmées écartées,
  heure de Conakry relue chaque minute et au retour au premier plan (`useMaintenant.ts`),
  « Parcourir les restaurants » au panier vide — aucun changement.
- AND-05 : déjà satisfait pour le menu des espaces (client, restaurateur, livreur avant les
  champs, équipe selon les droits du serveur). Complément livré ici : les Paramètres sont
  organisés en « Général » et « Avancé », chaque réglage dit sa portée (Cet appareil /
  Votre compte / Page du site), en-têtes accessibles, aucun réglage perdu (relecture indépendante).
- Preuves : mobile 1297/1297, typage à 0.

## LOT 5 · Consoles ADM-01 à ADM-07 · corrections livrées, recette lot 6 à venir

- ADM-01 : écart confirmé (audits indépendants du 30/11/2026). Navigation Catalogue à 390 px : grille d’onglets avec écart relevé, cellules et libellés en `min-width: 0` et `overflow-wrap: anywhere` (`admin.css`, bloc 899 px). Le mot insécable de « Fermetures d’établissements » ne rogne plus le bord.
- ADM-02 : barre d’enregistrement des textes compactée à l’état propre (`etx-barre-propre` : une ligne, actions inactives masquées), pleine hauteur conservée dès qu’une modification ou un message existe (`EditeurTextes.tsx`, `console-b.css`).
- ADM-03 : région du journal nommée et focalisable au clavier (`role="region"`, `aria-label`, `tabIndex`), compteur précisant « 200 plus récentes » au plafond (`audit/page.tsx`). Pagination complète : non livrée, la fonction `fn_lister_audit` ne reçoit que `p_limite` ; à décider si un décalage côté base est voulu.
- ADM-04 : rangées secondaires des cartes compactées à 390 px (`admin.css`, bloc 719 px) ; panneau « Action de support » remonté en tête de la colonne de droite du détail de commande, avant l’historique.
- ADM-05 : formulaire de paie réécrit avec les champs partagés `.field`, libellés associés (`htmlFor` et `id` Du, Au, Livreur), corps de panneau et bouton partagé à 44 px (`paie/page.tsx`) ; `min-width` des actions de paiement levé sur mobile. Relecture indépendante : le livreur choisi se perdait quand la période était invalide, corrigé (la liste des livreurs est lue même dans ce cas).
- ADM-06 : résumé de volet repliable : titre en `flex: 1 1 12rem` avec `overflow-wrap: anywhere`, résumé en seconde ligne pleine largeur à 390 px (`admin.css`) ; valeurs de `ListeChoix` et résumé de fusion protégés (`components.css`, `admin.css`).
- ADM-07 : accès directs par ancres dans Design (Réglages, Historique, Limites), liste des jetons sans défilement imbriqué sur mobile (`design.css`), libellés visibles contextuels « Couper : … » et « Réactiver : … » dans Mises à jour, accès directs par groupe de fonctionnalités avec ancrage sur la première carte du groupe.
- Couverture complémentaire : les 46 écrans restent inventoriés ; les listes vides pendant l’audit et les variations par rôle restent à éprouver au lot 6 avec des données de test.

## LOT 6 · Recette et clôture · exécutée le 2 décembre 2026, sans commit ni publication

### Versions employées
- Dépôt : branche `muse/maitre-lot1`, base `6c7017b5`, 47 entrées au statut git non commitées, dont ce registre lui-même, soit 46 fichiers des lots 1 à 5. Aucun code des lots 1 à 5 n’a été retouché pendant la recette ; seuls des artefacts ignorés par git (`.next`, `.wrangler`, `next-env.d.ts`) ont été régénérés par le serveur de recette.
- Site de recette : Next.js 16.3.8 en développement local (port 3108), servi avec un environnement Supabase factice (`exemple.invalid`, jetons fictifs) pour obtenir le rendu public sans lire aucun fichier `.env`. Les données affichées sont donc des états vides ou de repli, pas des données réelles.
- Mobile annoncée par le code du worktree : 3.1.27 (code 130) dans `packages/shared/src/application/version.ts`, confirmée visuellement sur `/installer` à 360 px (version, 40 Mo, retour au site, bouton de téléchargement en tête : SF-12).
- Émulateur `speedfood-essai` : application installée `com.speedfood.mobile` 3.1.30 (code 133), d’une provenance extérieure au worktree (build plus récent que le code local). Lancement à froid réussi, processus vivant, aucun `FATAL EXCEPTION` ni `SoLoaderDSONotFoundError` au journal ; écran de visite 1 sur 4 affiché avec le texte AND-03 au mot près, « Passer » et « Suivant » visibles (AND-01 et AND-03 observés sur cette version installée).
- En ligne : non revérifié pendant cette recette, le nom `speedfood.gn` n’a pas été résolu depuis la machine (échec DNS). La dernière version en ligne connue reste celle des lots précédents.

### Suites automatisées rejouées
- Typage du monorepo : 0 erreur (api, mobile, web, shared).
- Unitaires web : réussite (code de sortie 0), dont les contrôles SF-01 à SF-12, ADM et score qualité.
- Cloisonnement : 868 contrôles réussis, script effectivement rejoué pendant la recette (sortie « CLOISONNEMENT VÉRIFIÉ : 868 contrôles réussis »).
- Mobile : 1297 sur 1297. API : 973 sur 973.

### Recette navigateur (émulation d’appareil réelle, protocole de débogage Edge)
Mesure objective par page : largeur du document comparée à la fenêtre (`documentElement.scrollWidth` contre `innerWidth`), captures dans le dossier temporaire `recette-lot6c` de la machine.
- Accueil : aucun débordement à 320, 360, 390 et 1366 px. À 390 px, « Qu’est-ce que vous cherchez ? » et le champ d’article arrivent en tête (SF-02) ; à 994 px, la recherche, le sélecteur de localité et l’état « Aucun restaurant ouvert » tiennent sans rognage.
- Recherche `/recherche?q=pizza` : aucun débordement à 390 px (état sans données réelles, environnement factice).
- `/installer` : aucun débordement à 360 px ; version, taille et retour au site en tête (SF-12).
- `/aide` et `/acces` : aucun débordement à 390 px.
- Consoles `/system/...` sans session : « Page introuvable », conforme au garde-fou (404 pour les rôles non habilités). La recette connectée des repères ADM (filtres, détail, retour, confirmations par rôle) n’a pas été rejouée : elle exige un compte de test habilité, absent de cette session. Les corrections ADM reposent donc sur les audits statiques du lot 5, les suites et cette mesure d’encombrement, pas sur une observation connectée.
- Piège de mesure écarté : les captures Edge par taille de fenêtre rognaient la droite à 390 px, y compris sur le site témoin `example.com`. Ces images ont été invalidées et remplacées par l’émulation d’appareil ci-dessus ; aucun débordement mobile n’est donc retenu contre le site.
- Exercés ensuite, voir l’approfondissement ci-dessous : zoom 200 % simulé, texte agrandi, thème pendant une saisie, focus clavier et TalkBack. Reste non exercée : la recette connectée des consoles.

### Blocages et restes précis
- Construction de production locale impossible sans l’environnement réel : `next build` échoue sur « NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent être définies ». Aucun fichier `.env` n’a été lu ; la bascule vers un build de prévisualisation reste à faire sur la machine de Malika ou en intégration.
- Recette connectée des consoles et actions persistantes (sauvegardes, suppressions, rôles) : à rejouer avec les comptes et données de test, par rôle autorisé.
- Pagination du journal ADM-03 : toujours non livrée (limite de 200 sans décalage côté base), décision en attente.
- Téléphone réel ARM : démarrage, carte, sonnerie et poste fixe restent à prouver par Malika, comme convenu.

### Approfondissement de la recette (2 décembre 2026, même session)

Navigateur, toujours en émulation d’appareil réelle avec environnement factice, captures au dossier temporaire `recette-lot6d` :
- Largeurs complétées : `/restaurants`, `/guide` et `/commande` sans débordement à 994 et 1366 px ; l’accueil restait sans débordement à 320, 360, 390, 994 et 1366 px.
- Zoom 200 % simulé (facteur d’échelle 2 à 390 px) : aucun débordement. Texte agrandi (racine à 24 px) à 390 px : aucun débordement, les contrôles restent lisibles.
- Thème pendant une saisie : « poulet braise » tapé dans la recherche, panneau Thème ouvert (Clair, Sombre, Système, Personnalisé, Appliquer, Annuler, Réinitialiser), choix « Sombre » appliqué en aperçu Braise, saisie et focus conservés, aucun débordement. La déclinaison complète du lot 2 est donc exercée en situation.
- Focus clavier : après quatre tabulations, le focus est sur le lien « Panier » avec un contour de 3 px plein visible.
- Retours : la séquence de retour navigateur de cette recette est tombée sur l’historique propre de l’onglet de mesure (pages de la recette elle-même), donc le « Retour aux résultats » d’une fiche reste couvert par les unitaires SF-04 plutôt que par cette observation. La touche Entrée dans la recherche de l’accueil ne navigue pas à elle seule ; l’envoi passe par le bouton « Chercher ».
- Consoles par rôle : les neuf routes ADM (géographie, restaurants, textes, audit, commandes, paie, design, mises à jour, paramètres) répondent « Page introuvable » sans session, ce qui prouve le garde-fou pour le visiteur. La recette connectée par rôle reste impossible sans compte de test habilité ; la matrice des permissions reste couverte par le cloisonnement (868 contrôles) et les audits du lot 5. Aucune donnée de test n’a été écrite.

Émulateur `speedfood-essai`, application 3.1.30 installée, captures au même dossier :
- Visite complète parcourue par taps : écrans 1 à 4 conformes à AND-03 au mot près, « Passer » présent partout, « Précédent » dès l’écran 2, sortie par « Explorer les plats » vers l’accueil.
- Réseau lent simulé (profil GPRS avec délai) : l’accueil se charge, lieu Kipé, recherche et filtres utilisables.
- Reprise : passage à l’arrière-plan puis retour, l’accueil est restitué avec le lieu, sans repasser par la visite.
- Clavier : « poulet » saisi dans la recherche de l’accueil, le champ reste visible au dessus du clavier ; la recherche répond par l’état expliqué « La recherche de plats est indisponible pour le moment » avec heure de mise à jour Africa/Conakry (le catalogue n’est pas joignable depuis l’émulateur, limite connue), bouton de réessai présent.
- TalkBack : service activé et lié (dumpsys), rectangle de focus vert sur le champ de recherche ; désactivé ensuite. La lecture vocale ligne à ligne n’a pas été transcrite.

Restes inchangés après approfondissement : recette connectée des consoles par rôle avec données de test, build de production avec environnement réel, en ligne non revérifié (DNS), téléphone réel ARM chez Malika, pagination ADM-03 en décision.

## Inventaire des écrans (en cours)
- Android : accueil, recherche, panier, commandes, compte, fiche restaurant, détail plat, zoom
  photo, visite guidée — couverts au fil des lots 2 et 4.
- Site : accueil, recherche, fiche, panier, commande, connexion, inscription, compte, aide, guide,
  conditions, confidentialité, crédits — lot 3.
- Consoles : 46 écrans de navigation (matrice 1.4.0) — lot 5, repères ADM-01 à ADM-07.
