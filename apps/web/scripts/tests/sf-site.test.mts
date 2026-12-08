import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { classerResultats } from "../../src/lib/decouverte/classement";
import { estReferenceSansCommandes, libelleStatutRestaurant } from "../../src/lib/disponibilite/etat";
import { CLE_RETOUR_RESULTATS, DUREE_RETOUR_RESULTATS_MS, restaurantDuLien, retourDisponible } from "../../src/components/recherche/retour-resultats";
import { TYPES_ETABLISSEMENT, libelleReferencer, libelleTypeDemande, lireTypeEtablissement, validerDemandeReferencement } from "../../src/lib/site/referencement";

/** Registre SF du 30/11/2026 : SF-05 (lieu dans l'annuaire), SF-06 (budget), SF-10 (motif partenaire), SF-11 (ordre du formulaire). */
let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) { ko++; console.log(`ECHEC ${nom}\n   obtenu : ${JSON.stringify(obtenu)}\n   attendu: ${JSON.stringify(attendu)}`); }
  else console.log(`OK    ${nom}`);
}
const racine = process.env.SPEEDFOOD_RACINE ?? fileURLToPath(new URL("../../", import.meta.url));
const lire = (p: string) => readFileSync(join(racine, p), "utf8");

// SF-05 : « Kipé » trouve les restaurants de Kipé, même sans plat ni nom correspondant ; un plat correspondant passe devant.
const T = new Date("2026-11-30T12:00:00Z");
const resto = (id: string, nom: string, quartier: string, communeNom: string) => ({ id, nom, ouvert: true, accepteCommandes: true, photoUrl: "p", logoUrl: "l", horaires: "11h-22h", quartier, communeNom });
const plat = (id: string, nom: string) => ({ id, nom, prix: 10000, prixPromo: null, disponible: true, confirmeLe: new Date(T.getTime() - 3600_000).toISOString() });
const restaurants = [resto("K", "Atlas Cuisine", "Kipé", "Ratoma"), resto("B", "Chez Bonfi", "Bonfi", "Matam"), resto("S", "La Sauce", "Kaporo", "Ratoma")];
const plats = new Map([["K", [plat("k1", "Couscous")]], ["B", [plat("b1", "Riz gras")]], ["S", [plat("s1", "Sauce feuille")]]]);
const aucun = { ouvert: false, commandes: false, dispo: false };
const ids = (terme: string) => classerResultats({ terme, restaurants, platsParRestaurant: plats, fraicheurHeures: 6, maintenant: T, filtres: aucun }).map((r) => r.restaurant.id);
verifier("SF-05 : « Kipé » trouve le restaurant de Kipé", ids("Kipé"), ["K"]);
verifier("SF-05 : sans accent aussi", ids("kipe"), ["K"]);
verifier("SF-05 : la commune « Ratoma » trouve ses deux restaurants", ids("Ratoma").sort(), ["K", "S"]);
verifier("SF-05 : un lieu absent ne trouve rien", ids("Kankan"), []);
verifier("SF-05 : sans lieu renseigné, rien ne casse", classerResultats({ terme: "kipe", restaurants: [{ id: "X", nom: "X", ouvert: true, accepteCommandes: true, photoUrl: null, logoUrl: null, horaires: "" }], platsParRestaurant: new Map(), fraicheurHeures: 6, maintenant: T, filtres: aucun }).length, 0);

// SF-06 : le montant actif garde le filtre ; « Retirer le budget » le retire ; quartier par la liste à saisie.
const recherche = lire("src/app/recherche/page.tsx");
verifier("SF-06 : un montant mène toujours à ce montant", /BUDGETS\.map\(\(m\) => <Link key=\{m\} href=\{lien\(etat, \{ budget: String\(m\), page: undefined \}\)\}/.test(recherche), true);
verifier("SF-06 : montant actif annoncé (aria-current)", recherche.includes('aria-current={budget === m ? "true" : undefined}'), true);
verifier("SF-06 : « Retirer le budget » quand un budget est choisi", /\{budget \? <Link href=\{lien\(etat, \{ budget: undefined, page: undefined \}\)\}[^>]*>Retirer le budget<\/Link> : null\}/.test(recherche), true);
verifier("SF-06 : plus de liste déroulante native pour le quartier", /<select name="quartier"/.test(recherche), false);
verifier("SF-06 : liste à saisie du design système", lire("src/app/recherche/ChoixQuartierRecherche.tsx").includes("<ListeChoix"), true);

// SF-10 : le motif suit l'adresse après une navigation sans rechargement.
const partenaire = lire("src/app/devenir-partenaire/FormulairePartenariat.tsx");
verifier("SF-10 : le choix suit ?forme= (clic, lien direct, retour)", /if \(formeInitiale !== formeSuivie\) \{\s*setFormeSuivie\(formeInitiale\);\s*if \(formeInitiale\) setForme\(formeInitiale\);/.test(partenaire), true);

// SF-11 : coordonnées du responsable avant le lieu, position GPS facultative en dernier.
const ref = lire("src/app/inscription/FormulaireReferencement.tsx");
const pos = (t: string) => ref.indexOf(t);
verifier("SF-11 : Responsable avant le lieu", pos("<legend>Responsable</legend>") < pos("<legend>Où se trouve-t-il ?</legend>"), true);
verifier("SF-11 : position GPS en dernier, dans son propre groupe facultatif", pos('name="latitude"') > pos("<legend>Position (facultatif)</legend>") && pos("<legend>Position (facultatif)</legend>") > pos("<legend>Ce que vous servez</legend>"), true);

// SF-09 : règle de Malika (30/11/2026) : compte obligatoire pour envoyer une commande, parcourir est libre, exception de la commande à table.
const acces = lire("src/app/acces/page.tsx");
verifier("SF-09 : /acces ne dit plus « pas besoin de compte pour commander »", /Pas besoin de compte pour commander/.test(acces), false);
verifier("SF-09 : /acces ne dit plus « chacun avec son propre compte »", /chacun avec son propre compte/.test(acces), false);
verifier("SF-09 : /acces dit que le compte sert à envoyer la commande", acces.includes("Le compte sert à envoyer la commande."), true);
const conditions = lire("src/app/conditions/page.tsx");
verifier("SF-09 : conditions, compte requis sauf à table", conditions.includes("Il faut un compte client pour envoyer une commande") && !conditions.includes("vous pouvez commander sans compte. Avec"), true);
verifier("SF-09 : conditions datées du changement", conditions.includes("Version provisoire du 1er décembre 2026"), true);
verifier("SF-09 : l'aide dit toujours la règle", lire("src/app/aide/page.tsx").includes("Il faut un compte pour envoyer une commande"), true);

// Décision de Malika (30/11/2026) : « Guinée partout » dans les textes publics ; la phrase sur les commandes reste exacte (chaque restaurant les ouvre).
const publics = ["src/app/a-propos/page.tsx", "src/app/comment-ca-marche/page.tsx", "src/app/conditions/page.tsx", "src/app/devenir-partenaire/page.tsx", "src/app/installer/page.tsx", "src/app/quartiers/page.tsx", "src/app/restaurateurs/page.tsx", "src/components/PiedSite.tsx", "src/lib/cms/emplacements.ts", "src/lib/parametres/promesse-defauts.ts"];
verifier("Guinée : plus de Conakry comme périmètre dans les textes publics", publics.filter((p) => /Conakry/.test(lire(p))), []);
// ADM (02/12/2026) : un échec de « Enregistrer » sur les demandes de référencement ne doit plus être silencieux.
const actionsReferencement = lire("src/lib/system-admin/referencements.ts");
const pageReferencements = lire("src/app/system/catalogue/referencements/page.tsx");
verifier("ADM : les trois actions de la page des demandes renvoient une erreur au lieu de se taire", [
  actionsReferencement.includes("if (!r.ok) return { erreur: r.message };"),
  actionsReferencement.includes("La demande n'a pas pu être supprimée"),
  !actionsReferencement.includes("if (!r.ok) return;"),
  !actionsReferencement.includes("if (error) return;"),
], [true, true, true, true]);
verifier("ADM : la page des demandes affiche le résultat de chaque action", [
  /<form action={(changerStatut|rattacherCompte|supprimer)/.test(pageReferencements),
  pageReferencements.includes("<FormulaireAction action={changerStatutReferencementAction}"),
  pageReferencements.includes("<FormulaireAction action={rattacherCompteCandidatAction}"),
  pageReferencements.includes("<FormulaireAction action={supprimerReferencementAction}"),
], [false, true, true, true]);
verifier("ADM : la liste des statuts est recréée avec le statut enregistré (sinon elle revient à l'ancien après « Enregistrer »)", [pageReferencements.includes("<select key={d.statut} name=\"statut\"")], [true]);

// ADM (02/12/2026) : le journal d'audit et le tableau de bord ne comptent plus les restaurants en attente de deux façons différentes.
const sourcesAttente = ["src/lib/system-admin/journalAudit.ts", "src/lib/system-admin/audit-equipe-service.ts", "src/lib/system-admin/tableauDeBord.ts"].map(lire);
verifier("ADM : journal d'audit, application de l'équipe et tableau de bord écartent la démonstration", sourcesAttente.map((s) => s.includes(".eq(\"donnees_demo\", false)")), [true, true, true]);
verifier("ADM : la définition des commandes actives dit qu'elle n'a pas de limite de date", lire("src/lib/system-admin/audit-equipe-regles.ts").includes("sans limite de date"), true);

// Console livreur (02/12/2026) : messages de position justes.
const consoleLivreur = lire("src/app/livreur/ConsoleLivreur.tsx");
verifier("LIVREUR : hors ligne, l'erreur de position est effacée ; refus et signal introuvable ont chacun leur message", [
  consoleLivreur.includes("const messageErreurPosition = actif ? (erreurPosition"),
  consoleLivreur.includes("if (code === 1) return \"Localisation refusée"),
  consoleLivreur.includes("Position introuvable pour le moment"),
  consoleLivreur.includes("!etat.positionConnue && !messageErreurPosition"),
  !consoleLivreur.includes("Position indisponible : autorisez"),
], [true, true, true, true, true]);

// ADM-12 (02/12/2026) : le récapitulatif « 7 derniers jours » ne liste que les 7 derniers jours (la page charge 14 jours pour comparer).
verifier("ADM-12 : le récapitulatif de l'accueil restaurateur est limité à la période annoncée", lire("src/app/restaurant/(console)/page.tsx").includes("commandes={commandes.filter((c) => new Date(c.creeLe).getTime() >= maintenant.getTime() - PERIODE * 86_400_000)} jours={PERIODE}"), true);

// ADM-05 (02/12/2026) : « Texte d'origine » (49 fois sur Textes du site) fait au moins 44 px de haut (17 px mesurés à 360 px).
verifier("ADM-05 : la ligne « Texte d'origine » a une cible d'au moins 44 px", lire("src/app/console-b.css").includes(".ad-app .etx-origine summary { cursor: pointer; padding: 14px 0; }"), true);

// Puce active (« 14 jours ») : le texte suit le thème, il était blanc sur fond crème en thème sombre.
verifier("PUCE : le texte de la puce active n'est plus blanc fixe", /\.chip\.actif \{\s+background: var\(--encre\);\s+color: var\(--surface\);/.test(lire("src/app/components.css")), true);

// Thème sombre : surfaces jaunes et boutons saumon lisibles, sans casser les enfants à fond sombre.
const themeCss = lire("src/app/theme.css");
verifier("SOMBRE : surfaces jaunes (encre foncée), enfants à fond sombre préservés, boutons saumon", [themeCss.includes(".pub-rangee-etat:not(.ferme)"), themeCss.includes(":is(.chip, .btn-secondary, .pub-btn-clair)"), /\.pub-btn:not\(\.pub-btn-clair\), \.btn-primary\) \{\s+color: var\(--surface\);/.test(themeCss)], [true, true, true]);

// Thème sombre : pied de page et ticket lisibles (texte du pied de page suit --surface ; ticket garde son encre foncée).
verifier("SOMBRE : le pied de page n'a plus de blanc fixe et le ticket garde son encre", [!/\.site-pied \{[^}]*rgba\(255, 255, 255/.test(lire("src/app/cadre.css")), lire("src/app/cadre.css").includes("color: color-mix(in srgb, var(--surface) 82%, transparent)"), /\.pub-ticket \{\s+--encre: #2b211d;/.test(lire("src/app/public-mouvement.css"))], [true, true, true]);

// SF-05 (02/12/2026) : « Référencé, pas de commandes » distingue un restaurant sans commandes d'un restaurant fermé pour la nuit.
verifier("SF-05 : quatre situations, quatre libellés", [
  libelleStatutRestaurant({ ouvert: true, accepteCommandes: true }).texte,
  libelleStatutRestaurant({ ouvert: true, accepteCommandes: false }).texte,
  libelleStatutRestaurant({ ouvert: false, accepteCommandes: true }).texte,
  libelleStatutRestaurant({ ouvert: false, accepteCommandes: false }).texte,
], ["Ouvert", "Commandes en pause", "Fermé", "Référencé, pas de commandes"]);
verifier("SF-05 : seul « ni ouvert ni acceptant » est référencé sans commandes", [true, false].flatMap((o) => [true, false].map((a) => estReferenceSansCommandes({ ouvert: o, accepteCommandes: a }))), [false, false, false, true]);
const sourcesEtiquette = ["src/components/RestaurantCard.tsx", "src/app/restaurants/page.tsx", "src/app/restaurants/[id]/page.tsx", "src/components/site/CartePub.tsx", "src/components/accueil/AccueilFil.tsx"].map(lire);
verifier("SF-05 : catalogue, fiche et cartes de l'accueil utilisent le libellé « Référencé »", [
  sourcesEtiquette[0].includes("referencie ? LIBELLE_REFERENCE_SANS_COMMANDES"),
  sourcesEtiquette[1].includes("referencie={estReferenceSansCommandes(r)}"),
  sourcesEtiquette[2].includes("libelleStatutRestaurant(statutResto)") && sourcesEtiquette[2].includes("référencé sur Speedfood mais ne prend pas de commandes"),
  sourcesEtiquette[3].includes("estReferenceSansCommandes(restaurant) ? LIBELLE_REFERENCE_SANS_COMMANDES.court"),
  sourcesEtiquette[4].includes("estReferenceSansCommandes(restaurant) ? LIBELLE_REFERENCE_SANS_COMMANDES.court"),
], [true, true, true, true, true]);

// SF-01 (01/12/2026) : un compte sans profil client était enfermé (/compte renvoie vers /bienvenue, qui n'avait pas de déconnexion).
const bienvenue = lire("src/app/bienvenue/FormulaireBienvenue.tsx");
verifier("SF-01 : /bienvenue permet de se déconnecter", bienvenue.includes("<form action={deconnexionClientAction}") && bienvenue.includes("Se déconnecter"), true);
verifier("SF-01 : /compte renvoie toujours vers /bienvenue sans profil (la sortie doit donc y être)", lire("src/app/compte/page.tsx").includes('redirect("/bienvenue")'), true);

// SF-09 (01/12/2026) : « Livre à … » aussi sur les cartes du catalogue, même règle et même phrase que l'accueil.
const catalogueRestos = lire("src/app/restaurants/page.tsx");
const carteResto = lire("src/components/RestaurantCard.tsx");
const lectureLivraison = lire("src/lib/site/livraison-lecture.ts");
verifier("SF-09 : le catalogue lit la livraison vers le quartier ou la commune choisis", catalogueRestos.includes("libellesLivraisonCatalogue({ quartierId: quartier, communeSlug: communeFiltre || undefined }"), true);
verifier("SF-09 : chaque carte du catalogue reçoit sa phrase de livraison", (catalogueRestos.match(/livraisons\.get\(r\.restaurant\.id\) \?\? null/g) ?? []).length, 2);
verifier("SF-09 : la carte affiche la phrase seulement si elle existe", carteResto.includes('{livraison ? <p className="pub-carte-livraison">{livraison}</p> : null}'), true);
verifier("SF-09 : même phrase que l'accueil, interrupteur zones_livraison respecté", lectureLivraison.includes("libelleLivraison(statutLivraison(") && lectureLivraison.includes('fonctionnaliteActive("zones_livraison")'), true);
verifier("SF-09 : plus de « Le quartier d'abord » ni d'étape « Choisissez votre zone »", [lire("src/app/a-propos/page.tsx").includes("Le quartier d'abord"), lire("src/lib/cms/emplacements.ts").includes('defaut: "Choisissez votre zone"'), lire("src/app/comment-ca-marche/page.tsx").includes('titre: "Choisissez votre zone"')], [false, false, false]);

// SF-11 : un seul libellé, choisi par Malika le 30/11/2026 : « Référencer mon établissement ».
const anciensLibelles = ["src/app/acces/page.tsx", "src/app/inscription/page.tsx", "src/app/inscription/layout.tsx", "src/app/restaurant/nouveau/page.tsx", "src/app/restaurateurs/page.tsx", "src/components/PiedSite.tsx", "src/app/a-propos/page.tsx", "src/app/connexion/page.tsx", "src/app/entrer/page.tsx", "src/app/SelecteurRole.tsx"]
  .filter((p) => /Demander à être référencé|Être référencé|Faire référencer|Inscrivez-le|Créer mon compte restaurateur/.test(lire(p)));
verifier("SF-11 : plus d'ancien libellé de référencement", anciensLibelles, []);
verifier("SF-11 : le libellé unique est en place", ["src/app/acces/page.tsx", "src/app/inscription/page.tsx", "src/components/PiedSite.tsx"].every((p) => lire(p).includes("Référencer mon établissement")), true);

// Types d'établissement alimentaires (décision du 30/11/2026) : le libellé suit le type choisi ; « Autre » exige une précision.
verifier("types : dix commerces alimentaires", [...TYPES_ETABLISSEMENT], ["restaurant", "maquis", "epicerie", "cremerie", "dibiterie", "brasserie", "boulangerie", "cafe", "traiteur", "autre"]);
verifier("libellé neutre sans choix", libelleReferencer(null), "Référencer mon établissement");
verifier("libellés accordés", [libelleReferencer("epicerie"), libelleReferencer("cremerie"), libelleReferencer("dibiterie"), libelleReferencer("brasserie"), libelleReferencer("restaurant"), libelleReferencer("autre")], ["Référencer mon épicerie", "Référencer ma crèmerie", "Référencer ma dibiterie", "Référencer ma brasserie", "Référencer mon restaurant", "Référencer mon établissement"]);
verifier("type inconnu refusé", lireTypeEtablissement("pharmacie"), null);
const demandeBase = { organisation: "Chez Awa", commune: "Kaloum", quartier: "Almamya", indications: "", latitude: "", longitude: "", categories: "", specialites: "", prenom: "Awa", nom: "Diallo", email: "awa@exemple.org", telephone: "622 00 00 00" };
const autreSans = validerDemandeReferencement({ ...demandeBase, type: "autre", typePrecision: "" });
verifier("« Autre » sans précision : refusé", autreSans.ok ? "accepté" : autreSans.erreur, "Précisez votre activité (par exemple : vente de fruits, poissonnerie).");
const autreAvec = validerDemandeReferencement({ ...demandeBase, type: "autre", typePrecision: "  Poissonnerie  " });
verifier("« Autre » avec précision : gardée et nettoyée", autreAvec.ok ? [autreAvec.demande.type, autreAvec.demande.typePrecision] : autreAvec.erreur, ["autre", "Poissonnerie"]);
const cremerie = validerDemandeReferencement({ ...demandeBase, type: "cremerie", typePrecision: "ignoré" });
verifier("type précis : la précision est ignorée (contrainte de la base)", cremerie.ok ? [cremerie.demande.type, cremerie.demande.typePrecision] : cremerie.erreur, ["cremerie", null]);
verifier("console : libellé du type", [libelleTypeDemande("cremerie", null), libelleTypeDemande("autre", "Poissonnerie"), libelleTypeDemande("boulangerie", null)], ["Crèmerie", "Autre : Poissonnerie", "Boulangerie-pâtisserie"]);
const formulaire = lire("src/app/inscription/FormulaireReferencement.tsx");
verifier("formulaire : bouton accordé au type choisi", formulaire.includes('{enCours ? "Envoi…" : libelleReferencer(type)}'), true);
verifier("formulaire : aucun type présélectionné", /defaultChecked/.test(formulaire), false);
verifier("formulaire : précision demandée seulement pour « Autre »", formulaire.includes('{type === "autre" ? (') && formulaire.includes('name="type_precision"'), true);
const migration = lire("../../supabase/migrations/20261130120000_types_etablissement_alimentaires.sql");
verifier("migration : même liste que le code", TYPES_ETABLISSEMENT.every((t) => migration.includes("'" + t + "'")), true);
verifier("candidature appli : le type envoyé est lu, défaut restaurant", lire("src/lib/referencement/candidature.ts").includes('type: c.type === undefined ? "restaurant" : c.type,'), true);

// SF-04 : « Retour aux résultats » seulement sur la fiche de l'offre touchée, peu après, depuis la recherche.
const RID = "73bd8244-71ed-445c-862b-53b9b07ff207";
verifier("SF-04 : restaurant lu sur un lien d'offre", [restaurantDuLien("/restaurants/" + RID + "#plat-x"), restaurantDuLien("/restaurants"), restaurantDuLien(null)], [RID, null, null]);
const T0 = 1_000_000;
const memoire = JSON.stringify({ url: "/recherche?q=poulet", restaurant: RID, t: T0 });
verifier("SF-04 : même restaurant, récent → bouton", retourDisponible(memoire, RID, T0 + 60_000), true);
verifier("SF-04 : autre restaurant → pas de bouton", retourDisponible(memoire, "autre-id-0000", T0 + 60_000), false);
verifier("SF-04 : trop ancien → pas de bouton", retourDisponible(memoire, RID, T0 + DUREE_RETOUR_RESULTATS_MS + 1), false);
verifier("SF-04 : stockage illisible ou absent → pas de bouton", [retourDisponible("{pas du json", RID, T0), retourDisponible(null, RID, T0), retourDisponible(JSON.stringify({ url: "/ailleurs", restaurant: RID, t: T0 }), RID, T0)], [false, false, false]);
verifier("SF-04 : clé de stockage", CLE_RETOUR_RESULTATS, "sf_retour_resultats");
verifier("SF-04 : la recherche retient l'offre, la fiche propose le retour", lire("src/app/recherche/page.tsx").includes("<MemoireResultats />") && lire("src/app/restaurants/[id]/page.tsx").includes("<RetourResultats restaurantId={restaurant.id}>"), true);

// SF-08 : trois espaces sur /acces.
const accesPage = lire("src/app/acces/page.tsx");
verifier("SF-08 : client, restaurateur et livreur", ["acces-piste-client", "acces-piste-resto", "acces-piste-livreur"].every((id) => accesPage.includes(`id="${id}"`)), true);
verifier("SF-08 : connexion livreur vers sa console", accesPage.includes('href="/connexion?suite=/livreur"'), true);

// SF-02 : titre tourné vers la recherche ; la localité en second.
const emplacements = lire("src/lib/cms/emplacements.ts");
verifier("SF-02 : titre de l'accueil", emplacements.includes('defaut: "Trouvez le plat qui vous fait envie, partout en Guinée."'), true);
verifier("SF-02 : localité présentée comme alternative", emplacements.includes("Ou parcourez les restaurants d'une localité"), true);
verifier("SF-02 : bandeau défilant masqué aux lecteurs d'écran (lu une seule fois)", lire("src/components/accueil/AccueilBandeau.tsx").includes('className="pub-bandeau" aria-hidden="true"'), true);

// SF-12 : pages annexes.
const aide = lire("src/app/aide/page.tsx");
verifier("SF-12 : accès rapide Commander / Payer / Suivre", ["aide-commander", "aide-payer", "aide-suivre"].every((a) => aide.includes(`ancre: "${a}"`)) && aide.includes("<AccesRapide"), true);
const conf = lire("src/app/confidentialite/page.tsx");
verifier("SF-12 : sommaire de la confidentialité relié à chaque partie", conf.split('<a href="#conf-').length === conf.split('<h2 id="conf-').length && conf.split('<h2 id="conf-').length > 5 && conf.includes('aria-label="Sommaire"'), true);
verifier("SF-12 : recherche dans les crédits", lire("src/app/credits-photos/page.tsx").includes('<FiltreListe conteneurId="credits-liste"') , true);
verifier("SF-12 : retour au site depuis l'installation", lire("src/app/installer/page.tsx").includes('<LienRetour href="/">Retour au site</LienRetour>'), true);

// SF-07 : sur téléphone, le panier n'est plus dans l'en-tête là où la barre du bas l'offre déjà.
const css = lire("src/app/public.css");
verifier("SF-07 : panier d'en-tête masqué sur téléphone avec barre basse", /@media \(max-width: 899px\) and \(min-height: 521px\) \{\s*\.avec-navigation \.pub-panier \{\s*display: none;/.test(css), true);
verifier("SF-07 : la barre du bas garde son accès Panier", lire("src/components/NavigationClient.tsx").includes('href="/panier"'), true);

if (ko > 0) { console.log(`\n${ko} échec(s)`); process.exit(1); }
console.log("\nContrôles du lot SF (site) : tous passent.");
