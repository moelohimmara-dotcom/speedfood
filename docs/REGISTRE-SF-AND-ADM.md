# Registre SF / AND / ADM : état vérifié au 30 novembre 2026

Point de départ du chantier « correction complète du web, d'Android et des consoles (direction Mangue) ». Chaque ligne dit ce qui a été **vérifié** ce jour, pas ce qui était prévu. Les constats ouverts seront corrigés par sous-lots ; ce registre est mis à jour à chaque fermeture.

Précédent registre (lots Expo de novembre) : [REGISTRE-CORRECTIONS-APPLI-EXPO.md](REGISTRE-CORRECTIONS-APPLI-EXPO.md).

## Base de travail

| Élément | Valeur relevée le 30/11/2026 |
|---|---|
| Code de référence | `master` = `18916f3b` (PR 29 fusionnée) |
| Site en ligne | Cloudflare Worker `speedfood-app`, version `08612683` (puis `1432e741` après la PR 30, master `0da3fb3e`) |
| Appli Android publiée | `com.speedfood.mobile` **3.1.27** (code 130), 40 008 082 octets ; `/speedfood-mobile.apk` redirige vers `speedfood-mobile-3.1.27.apk` ; `/installer` affiche « version 3.1.27 · 40 Mo » |
| Candidat Android | 3.1.28 (code 131), branche `candidat-3.1.28` (= `parametres` + `chiffres-fixes`), build v8 (run 46429375110), **non publié** |
| Émulateur | `speedfood-essai`, Android 37 x86_64, candidat v8 signé avec la clé d'essai |
| Comptes de test | client `mistermarcket` (créé le 30/11) ; `malikamorgan17` (client seul, sans restaurant) ; `moelohimmara` (client, restaurant « barbie food », livreur, équipe super_admin). Malika tape elle-même les identifiants. |
| Ancienne appli Kotlin | bloc version `2.47.0` (code 51), toujours servi pour les anciennes installations |

Attribution des preuves historiques : le crash `SoLoaderDSONotFoundError` est confirmé sur **3.1.18** et **3.1.24** (`com.speedfood.mobile`), corrigé en **3.1.25** ; les quatre écrans de visite d'origine venaient de la démo client 0.1.0 (`com.speedfood.clientdemo`).

## Légende

- **Clos** : critère validé sur l'interface, preuve citée.
- **Fait, à publier** : corrigé et vérifié sur un candidat non publié.
- **Partiel** : une partie corrigée, le reste décrit.
- **Ouvert** : reproduit le 30/11, pas encore corrigé.
- **À vérifier** : correction présente, vérification bloquée (raison donnée).

## Site public (SF)

Relevés du 30/11 sur le site en ligne, largeur 360 px sauf mention.

| Id | Prio | Écran | État | Constat du 30/11 | Critère de fermeture |
|---|---|---|---|---|---|
| SF-01 | P0 | `/commande`, `/entrer`, `/connexion` | **À vérifier** | Corrigé le 28/11 (`avecSuite` garde `suite=/commande`, lien `/conditions`, test `reprise-commande.test.mts`). Après un mot de passe faux, `suite` est gardé. La connexion **réussie** puis la restitution du panier (même restaurant, mêmes articles, mêmes quantités) n'ont jamais été vues. Comptes de test disponibles depuis le 30/11. | Panier rempli → Créer un compte → Connexion client → connexion réussie → récapitulatif identique, à 360 px et au bureau. |
| SF-02 | P1 | Accueil `/` | **Clos** (PR 36, site c5894c2a, vérifié en ligne le 01/12) : titre « Trouvez le plat qui vous fait envie, partout en Guinée. », localité présentée en alternative (« Ou parcourez les restaurants d'une localité »). Le bandeau défilant était déjà masqué aux lecteurs d'écran : la « double lecture » relevée venait de l'outil de relevé, pas du site | Le champ « Qu'est-ce que vous cherchez ? » est présent, mais sous le titre « Les restaurants de votre localité » ; le bloc « Où souhaitez-vous commander ? » et le bandeau des quartiers passent avant les offres. La liste défilante des quartiers et cuisines est **lue deux fois** (copie pour l'animation, non masquée aux lecteurs d'écran). | Recherche en premier plan, premières offres juste dessous, quartier en choix secondaire ; bandeau dupliqué masqué (`aria-hidden`). |
| SF-03 | P1 | `/recherche` | **Lots 1 et 2 en ligne** (PR 38, 39, 40 ; appli 3.1.29 publiée le 01/12) ; **lot 3 codé, à déployer** (branche `recherche-lot3` : compteurs anonymes affiché/touché, exploration de Thompson sur les familles et les découvertes, « Souvent commandés ensemble » sur les vraies commandes, tableau de bord « Recherche et suggestions » dans la console). Lot 2 : (branche `recherche-lot2` : profil de goûts à décroissance exponentielle, « Pour vous » à l'accueil avec Commander à nouveau, plats préférés et découvertes variées par MMR, recherche personnalisée et « Déjà commandé », familles selon l'heure, interrupteur « Suggestions personnalisées » activé par défaut, mention confidentialité et conditions). Lot 1 : équivalences culinaires (foutou → foufou, tô, placali…, étiquetés « Plat voisin »), clé phonétique, plat demandé cherché partout et mis côte à côte avec la meilleure offre près de vous, « Le moins cher » / « Le plus proche », message quand le plat manque ou est épuisé, familles en images (accueil et recherche), journal anonyme des recherches sans offre (migration à appliquer). Défaut corrigé au passage : « foutou » trouvait « cuit au four », « tô » trouvait « tomate ». Reste : diversité des suggestions, alerte de retour, personnalisation (lots 2 et 3) | « poulet braise » donne 38 offres et « 270 suggestions plus larges » ; l'accent manquant est toléré ; libellés « Commandes ouvertes », « Plat confirmé à hh:mm ». Non vérifiés : fautes simples, ordre « exact éloigné avant partiel proche », recherche au-delà du premier lot paginé, distinction « Chercher un plat » / « Parcourir les restaurants ». | Les quatre cas ci-contre vérifiés et testés. |
| SF-04 | P1 | Fiche restaurant + ancre plat | **Clos** (PR 36, en ligne ; parcours de retour vérifié en local seulement) : « Retour aux résultats » sur la fiche ouverte depuis une offre (navigateur seul, sans calcul serveur) ; vérifié en local à 360 px : requête, budget et position dans la liste (713 px) restitués | Le lien d'une offre porte `#plat-…` ; le plat s'affiche sous l'en-tête collant (`scroll-margin-top: 96px`, en-tête 68 px). **Pas de « Retour aux résultats »** : seul « Retour aux restaurants » existe, la requête et les filtres sont perdus. | Retour aux résultats avec requête, tri, filtres et défilement restitués. |
| SF-05 | P1 | `/restaurants` (annuaire), textes | **Partiel** (recherche en ligne, version `1432e741`, vérifiée : « Kipé » → 6 restaurants ; textes « Guinée » : PR en cours) | **Correction** : le quartier et la commune du restaurant comptent dans la recherche (`classement.ts`, test `sf-site`) ; en local, « Kipé » trouve les 6 restaurants de Kipé. **Constat** : `/restaurants?q=Kipé` affiche « Aucun restaurant ne correspond » alors que l'accueil annonce « Kipé : 6 restaurants, 4 ouverts ». Textes qui réduisent à Conakry : accueil (« Phase pilote … certaines zones de Conakry »), `/installer` (« Les restaurants de Conakry dans votre poche »), `/restaurateurs` (« en vitrine à Conakry »). | Kipé remonte ses restaurants ; distinction référencé / commandes possibles / livraison ; textes à l'échelle de la Guinée. |
| SF-06 | P1 | `/recherche` budget | **Clos** (en ligne, version `1432e741`, vérifié le 30/11) | **Correction** : le montant actif garde le filtre (`aria-current`), « Retirer le budget » ajouté, quartier par la liste à saisie `ListeChoix` qui relance la recherche (vérifié en local à 360 px : « kip » puis Entrée → Kipé, budget gardé, aucune offre masquée). **Constat** : Le montant actif est un lien qui **retire** le filtre (`budget=30000` → URL sans budget). Pas de « Retirer le budget ». Le choix du quartier est une liste déroulante d'environ 150 entrées, pas le sélecteur à saisie. Frais : « Livraison à confirmer » affiché à part du prix (partiellement conforme). | Toucher le montant actif le garde ; « Retirer le budget » visible ; sélecteur de quartier à saisie ; prix et frais connus séparés. |
| SF-07 | P2 | Navigation mobile | **Clos** (PR 37, site b0cad58d, vérifié en ligne le 01/12) : sur téléphone, le panier d'en-tête est retiré là où la barre du bas l'offre (choix du 01/12 : barre du bas) ; il reste dans l'en-tête sur les pages sans barre basse et en fenêtre basse ; le pied garde « Mon panier ». Focus sous l'en-tête collant toujours non vérifié | « Aller au contenu » apparaît bien au clavier (8 à 53 px, au-dessus du bandeau d'installation). Trois accès au panier sur mobile : en-tête, barre basse, pied de page. Focus sous l'en-tête collant : non vérifié. | Un seul accès panier principal sur mobile ; aucun focus masqué par l'en-tête ou la barre basse (WCAG 2.4.11). |
| SF-08 | P1 | `/acces` (Mon compte visiteur) | **Clos** (PR 36, vérifié en ligne le 01/12) : carte « Je suis livreur » sur `/acces` (connexion à l'espace livreur, contact de l'équipe pour devenir livreur) | Le web propose **Client** et **Restaurateur**, pas **Livreur**. L'appli Android propose les trois (vérifié). | Les trois choix, chacun vers une démarche réelle ; intention client déjà connue depuis la commande. |
| SF-09 | P1 | Textes publics | **Fait côté code, à déployer** (règle de compte en ligne, version `d1e8c939` ; « Le plat d'abord » et étape « Cherchez un plat » en ligne ; « Livre à [quartier] » ajouté aux cartes du catalogue `/restaurants` le 01/12/2026, même règle que l'accueil. **Reste hors code** : aucun des 20 vrais restaurants n'a déclaré ses zones de livraison, les 60 zones déclarées sont celles de la démonstration ; à faire remplir par les restaurateurs dans « Zones desservies ») | **Décision de Malika (30/11)** : compte obligatoire pour envoyer une commande, parcourir libre, exception de la commande à table autorisée par le restaurant (comme le code). **Correction** : `/acces` (« Un même compte Speedfood peut ensuite servir à plusieurs espaces », « Le compte sert à envoyer la commande »), conditions d'utilisation (clause clients, version du 30 novembre 2026), « Mes commandes » (commande à table sans compte). **Constat initial** : Contradictions : `/acces` dit « Deux espaces séparés, chacun avec son propre compte » (un compte porte pourtant plusieurs rôles) et « Pas besoin de compte pour commander » ; `/aide` dit « Il faut un compte pour envoyer une commande ». « Livre à [quartier] » absent. « Quatre étapes : 1. Choisissez votre zone » garde la logique « le quartier d'abord ». | Règle de compte confirmée par Malika, puis aide, guide, conditions, confidentialité et accueil alignés. |
| SF-10 | P2 | `/devenir-partenaire` | **Clos** (en ligne, version `1432e741`, vérifié le 30/11) | **Cause** : le lien change `?forme=` sans recharger la page et le formulaire gardait son premier choix (le serveur cochait pourtant le bon). **Correction** : le choix suit l'adresse (vérifié en local, vrai clic → « Contribuer »). **Constat** : Après « Je choisis cette voie » sur Contribuer, et même avec le lien direct `?forme=contribuer#proposer`, le formulaire reste sur **Investir**. | La carte choisie présélectionne son motif (clic, lien direct, retour navigateur). |
| SF-11 | P2 | `/restaurateurs`, `/inscription` | **Clos** (en ligne, version `7d2984ba` : ordre, entrée « Référencer mon établissement », libellé accordé au type, promesse de rappel sous 48 heures confirmée par Malika le 30/11) | **Correction** : Responsable juste après le nom de l'établissement, puis lieu, offre, et « Position (facultatif) » en dernier. **Constat** : Formulaire : Latitude et Longitude (facultatives) **avant** Prénom, Nom, e-mail, téléphone. Libellés « Demander à être référencé » / « Être référencé » / « Faire référencer » à harmoniser. Promesse « l'équipe vous rappelle sous 48 heures » à confirmer. | Coordonnées avant position ; un seul libellé ; délai confirmé par Malika. |
| SF-12 | P2 | `/installer`, `/aide`, `/confidentialite`, `/credits-photos` | **Clos** (PR 36, vérifié en ligne le 01/12) : accès rapide Commander / Payer / Suivre en tête de l'aide, sommaire de la confidentialité (13 parties), recherche dans les crédits (« poulet » : 122 → 9), « Retour au site » sur `/installer`. Guide au clavier non vérifié | `/installer` : version et poids conformes (3.1.27 · 40 Mo), pas de retour au site dans le contenu. `/aide` sans accès rapide « Commander / Payer / Suivre ». `/confidentialite` sans sommaire. `/credits-photos` sans recherche. Guide au clavier non vérifié. | Les quatre ajouts faits ; guide parcouru au clavier. |
| SF-13 | P0 | `/connexion/nouveau-mot-de-passe` | **Clos** | Incident du 30/11 : un lien de réinitialisation échoué + un autre compte resté connecté = mot de passe changé sur le mauvais compte. Corrigé (PR 29, marque `sf_recuperation`), déployé (`08612683`), vérifié en ligne : page refusée sans lien réussi. | — |
| SF-14 | P2 | E-mail de réinitialisation | **Ouvert** | Le lien a été consommé avant le clic (probablement l'analyse des liens de Gmail). | Modèle d'e-mail avec page de confirmation à bouton (le lien ne consomme rien tout seul). |
| SF-15 | P2 | `/auth/application` | **Clos** | Refus ou abandon Google/Facebook : retour automatique à l'appli et bouton « Retour à Speedfood » (PR 29, déployé, vu en ligne). | — |

## Android (AND)

| Id | Prio | Écran | État | Constat et preuve | Critère de fermeture |
|---|---|---|---|---|---|
| AND-01 | P0 | Démarrage | **Clos** | `SoLoaderDSONotFoundError` sur `libreactnative.so` (3.1.18, 3.1.24) corrigé en 3.1.25 (PR 26) ; 3 démarrages à froid sur 3 sans FATAL (rapport du 29/11 « Démarrage, logo et visite guidée », hors dépôt). | — |
| AND-02 | P1 | Lancement, logo | **Partiel** | Logo dès l'écran natif, vapeur brève, logo fixe en animations réduites, reprise sur le même processus (PR 26). Mesures faites sur émulateur seulement. | Mesures logo / premier écran utilisable sur téléphone réel ; vidéo jointe. |
| AND-03 | P1 | Visite guidée | **Clos (émulateur)** | Quatre écrans aux textes du cahier (`parcours-accueil.ts`), « Passer » partout, « Précédent » dès le 2ᵉ, « Explorer les plats » / « Terminer la visite », grand texte 1,3 vérifié (PR 26). | — |
| AND-04 | P1 | Recherche par article | **Clos (émulateur)** | Recherche globale dans le catalogue (PR 24, rapport du 29/11). | — |
| AND-05 | P1 | Chargement | **Partiel** | Champs et filtres immobiles pendant le chargement (28/11). Garde contre une réponse ancienne : présente dans le cache du catalogue, non revérifiée sur l'émulateur. | Saisie rapide sur réseau lent : seule la dernière requête s'affiche. |
| AND-06 | P1 | Heure et ouverture | **Clos (émulateur)** | Heure `Africa/Conakry` relue à la reprise (28/11). | — |
| AND-07 | P1 | Restaurant fermé | **Clos (émulateur)** | Raison affichée près du bouton (28/11). | — |
| AND-08 | P1 | Panier vide | **Clos (émulateur)** | « Parcourir les restaurants » (vu le 30/11). | — |
| AND-09 | P1 | Mon compte visiteur | **Clos (émulateur)** | Choix Client / Restaurateur / Livreur avant le formulaire, « Continuer sans compte » (vu le 30/11). | — |
| AND-10 | P1 | Paramètres | **Fait, à publier** | Paramètres de l'application + Général / Avancé pour Client, Restaurant, Livreur, Équipe, portée de chaque ligne, passage d'un espace à l'autre (3.1.28 v6 à v8, captures `essai-emulateur/parametres-3128/`). | Publication de la 3.1.28. |
| AND-11 | P1 | Apparence | **Partiel** | Clair, Sombre, Système, Personnalisé (aperçu, Appliquer, Annuler, Réinitialiser), changement à chaud qui garde saisie et fenêtre ouverte (vérifié). Sélecteur réservé au pilote (7 appuis). **Valeurs différentes du cahier** : fond clair `#FFF6ED` (cahier `#FFF8E7`), sombre `#17110E` (cahier « Braise » `#251C19`). Écrans hors lot pilote non migrés. | Décision palette, migration de tous les écrans, sélecteur ouvert à tous. |
| AND-12 | P1 | Connexion Google / Facebook | **Fait, à publier** | Onglet intégré, retour au formulaire e-mail après abandon (3.1.28 v5). | Publication + essai Google complet sur téléphone réel. |
| AND-13 | P2 | Connexion, rôle absent | **Fait, à publier** | Message « Ce compte n'a pas encore de restaurant » (v7, vu avec `malikamorgan17`). | Publication. |
| AND-14 | P1 | TalkBack | **Partiel** | Arbre d'accessibilité des Paramètres sans élément muet ; aperçu, interrupteurs et puces corrigés (v8). Les gestes TalkBack ne se pilotent pas par adb. | Parcours au doigt avec TalkBack sur téléphone réel. |
| AND-15 | P1 | Barres système, clavier, modales | **Partiel** | Fenêtres plein écran des Paramètres corrigées (barres couvertes, zones sûres). Pas d'audit écran par écran (encoche, navigation 3 boutons, clavier ouvert). | Audit des écrans principaux en navigation gestuelle et 3 boutons. |
| AND-16 | P2 | Préférences | **Fait, à publier** | Message d'enregistrement sous le bouton, « Quitter sans enregistrer ? », coupure réseau = échec honnête puis reprise (v6). | Publication. |

## Fondations de design (DS)

| Id | Prio | État | Constat | Critère de fermeture |
|---|---|---|---|---|
| DS-01 | P1 | **Ouvert** (décision) | Palette Mangue du cahier (`#FFF8E7`, `#FFFEFC`, `#2B211D`, `#B82A20`, `#FFC247`, `#FFF0CF` / `#8A4B00`) et Braise (`#251C19`, `#342621`, `#FFF6ED`, `#FF8D7C` / `#241715`) non appliquées telles quelles. | Valeurs validées par Malika, contrastes AA testés, mêmes rôles sur le web et Android. |
| DS-02 | P1 | **Ouvert** | Le site n'a pas de thème (pas de Sombre / Système / Personnalisé). | Jetons par usage côté web, quatre modes, consoles comprises. |
| DS-03 | P1 | **Partiel** | Android : composants partagés thémés (bouton, champ, fenêtre, ligne de réglage, choix unique) ; les autres écrans restent à migrer par lots. | Tous les écrans livrés fonctionnent dans les quatre modes. |

## Consoles d'administration (ADM)

| Id | Prio | État | Constat | Critère de fermeture |
|---|---|---|---|---|
| ADM-00 | P0 | **Fait** (audit du 30/11, 17:27–18:05) | 46 pages de la console Équipe et 14 de la console Restaurateur (barbie food) + la console Livreur, relevées en lecture seule avec le compte `moelohimmara` (super_admin), à 360 px et 1 280 px : débordement, éléments hors cadre, tableaux non défilables, textes coupés, cibles tactiles sous 32 px, erreurs. Aucune écriture. | — |
| ADM-01 | **P0** | **Ouvert** (décision et paiement : Malika) | **Le site dépasse la limite de calcul du forfait gratuit Cloudflare Workers.** Journal en direct (`wrangler tail`, 18:10) : 7 requêtes sur 35 coupées en `exceededCpu` à **10 ms** (limite du forfait gratuit), y compris l'accueil, `/recherche` et `/restaurants` ; les requêtes réussies consomment 300 à 970 ms. Échantillon public : 8 erreurs 503 sur 36. Console : erreur 1102 sur Bannières, Commandes, Paie, Doublons, Design, Supervision, Géographie, tableau de bord restaurateur ; **Réinitialisation échoue à chaque essai** (4/4). | Passer au forfait Workers Paid (limite de calcul de 30 s par requête) ou réduire le calcul par page de deux ordres de grandeur ; plus aucune erreur 1102 / 503 sur un échantillon de 200 requêtes. |
| ADM-02 | P1 | **Corrigé, à déployer** (branche `consoles-adm`) : `sessionIndisponible()` distingue panne et absence de session ; le proxy sert une page 503 « Service momentanément indisponible, vous êtes toujours connecté » ; les contextes des consoles lèvent une erreur (page « réessayez ») au lieu de 404 ou de la connexion | Quand le serveur ne joint pas Supabase (après une erreur de ressources), `proxy.ts` lit `getUser().data.user` sans regarder l'erreur : la personne connectée est traitée comme déconnectée (console → « Page introuvable », `/compte` → page de connexion). Constaté deux fois le 30/11 ; la session était intacte (aucune déconnexion dans les journaux d'authentification) et est revenue d'elle-même quelques minutes plus tard. | Une erreur réseau ou serveur donne « Service momentanément indisponible, réessayez » (503), jamais une fausse déconnexion. |
| ADM-03 | P2 | **Corrigé, à déployer** : titre propre à chaque page (« Géographie », « Rôles système »…), le groupe au-dessus en petites capitales (`PageHeader groupe=`) | Titres génériques : « Catalogue » sur 7 pages différentes (Restaurants, Référencements, Géographie, Couverture, Liste d'attente, Partenariats, Mises en avant), « Accès » sur 5 (Comptes, Doublons, Numéros, Rôles, Paliers), « Contenu » sur 2 (Pages, Médias). | Chaque page a son titre propre, le groupe passe en fil d'Ariane. |
| ADM-04 | P2 | **Corrigé, à déployer** (préventif : le dépassement de 3 px n'a pas pu être revu) : colonne minimale `min(100%, 6.25rem)`, onglet `min-width: 0` | À 360 px, la rangée d'onglets du Catalogue dépasse le bord droit (dernier onglet jusqu'à 363 px) sur 8 pages, sans défilement. | Onglets défilants ou repliés, rien hors cadre à 320 px. |
| ADM-05 | P2 | **À confirmer à l'œil** : une seconde mesure (30/11, 18:30) ne retrouve ni texte coupé ni petite cible sur Géographie ; les premières valeurs comptaient sans doute les options des listes et des cases à cocher dont l'étiquette est la vraie cible | Géographie à 360 px : 100 textes coupés et 70 commandes de moins de 32 px de haut ; Textes du site : 49 commandes sous 32 px. | Textes lisibles en entier (retour à la ligne ou accès au texte complet), cibles d'au moins 44 px. |
| ADM-06 | P3 | **À confirmer à l'œil** (même réserve que ADM-05) | Cibles sous 32 px à 360 px : Campagnes (9), Paie (3), Design (3), Référencements (2), Incidents (2), Finances (2), Reçus et factures restaurateur (2). Design lent (9,3 s à 360 px). | Cibles d'au moins 44 px. |
| ADM-07 | P3 | **Corrigé, à déployer** : titres « Console livreur » et « Devenir livreur » (le gabarit ajoute « · Speedfood ») | Console livreur : titre d'onglet « Console livreur · Speedfood · Speedfood » (nom en double). | Titre sans doublon. |
| ADM-08 | — | **Sans défaut mesuré** | Restaurateur : commandes, ouverture, menu, menu du jour, profil (1 texte coupé), affiche, avis, positionnement, réservations, salle, tables. Équipe : taxonomie, menus, confirmation des menus, établissements, contacts, répartition, quarts, livraisons, livreurs, paiements, finances, scores, avis, aide au choix, paramètres (sauf réinitialisation), mises à jour, audit. Aucun tableau non défilable, aucune page qui déborde. Limite : mesures automatiques ; les modales, formulaires remplis et états d'erreur restent à voir à l'œil. | — |

## Recette (RC) : couverture actuelle

| Domaine | État |
|---|---|
| Navigateurs 320 / 360 / 390 px, tablette, 1 366 px, fenêtre basse, zoom 200 % | 360 px seulement (ce registre) |
| Scénario « poulet braise » sans quartier / Kipé / budget 30 000 / offre éloignée / retour | Recherche et budget relevés ; retour avec contexte absent (SF-04) |
| Panier, connexion directe, détour par inscription, erreur, retour à la commande | Erreur vérifiée (28/11) ; succès à faire (SF-01) |
| Android : démarrage à froid, reprise, hors ligne, réseau lent | Démarrage et reprise (29/11), hors ligne sur les Préférences (30/11) |
| Android : installation neuve, visite complète, trois rôles visiteur | Visite (29/11), rôles (30/11) |
| TalkBack, grands caractères, animations réduites, clavier, barres système | Grands caractères et animations (29/11), TalkBack partiel (AND-14) |
| Thème avec formulaire rempli | Fait sur Android (30/11) |
| Consoles : tâches principales par rôle | Non commencé (ADM-00) |

## Prochains sous-lots proposés

1. **SF-01** : vérification connectée (compte de test), aucune modification attendue.
2. **SF-05, SF-06, SF-10, SF-11** : défauts reproduits, corrections ciblées sur le site.
3. **SF-09** : règle de compte à confirmer par Malika, puis harmonisation des textes.
4. **ADM-00** : audit des consoles avec le compte super_admin.
5. **DS-01** : décision palette Mangue / Braise avant toute migration de couleurs.

## Décisions de Malika (30/11/2026)

| Sujet | Décision | Effet |
|---|---|---|
| Compte pour commander | Obligatoire pour envoyer une commande ; parcourir est libre ; exception de la commande à table autorisée par le restaurant | PR 31, en ligne (`d1e8c939`) |
| Libellé du référencement | Entrée « Référencer mon établissement » ; une fois le type choisi, « Référencer mon épicerie », « Référencer ma crèmerie »… | PR 33 ; appli sur `parametres` (3.1.28) |
| Types d'établissement | Tout commerce alimentaire : restaurant, maquis ou gargote, épicerie, crèmerie, dibiterie, brasserie, boulangerie-pâtisserie, café, traiteur, autre (précisé, vérifié au rappel) | Migration `20261130120000_types_etablissement_alimentaires` appliquée en production le 30/11 ; site PR 33 ; appli `parametres` |
| Délai de rappel | « L'équipe vous rappelle sous 48 heures » est tenu : promesse gardée | Aucun changement |
| Périmètre affiché | « Guinée » partout dans les textes publics ; la phrase sur les commandes reste exacte (« chaque restaurant indique s'il prend des commandes et où il livre ») | PR « textes Guinée » |
