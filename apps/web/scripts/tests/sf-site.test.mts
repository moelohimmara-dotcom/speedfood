import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { classerResultats } from "../../src/lib/decouverte/classement";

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
verifier("SF-06 : un montant mène toujours à ce montant", /BUDGETS\.map\(\(m\) => <Link key=\{m\} href=\{lien\(etat, \{ budget: String\(m\), tout: undefined \}\)\}/.test(recherche), true);
verifier("SF-06 : montant actif annoncé (aria-current)", recherche.includes('aria-current={budget === m ? "true" : undefined}'), true);
verifier("SF-06 : « Retirer le budget » quand un budget est choisi", /\{budget \? <Link href=\{lien\(etat, \{ budget: undefined, tout: undefined \}\)\}[^>]*>Retirer le budget<\/Link> : null\}/.test(recherche), true);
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
verifier("SF-09 : conditions datées du changement", conditions.includes("Version provisoire du 30 novembre 2026"), true);
verifier("SF-09 : l'aide dit toujours la règle", lire("src/app/aide/page.tsx").includes("Il faut un compte pour envoyer une commande"), true);

// Décision de Malika (30/11/2026) : « Guinée partout » dans les textes publics ; la phrase sur les commandes reste exacte (chaque restaurant les ouvre).
const publics = ["src/app/a-propos/page.tsx", "src/app/comment-ca-marche/page.tsx", "src/app/conditions/page.tsx", "src/app/devenir-partenaire/page.tsx", "src/app/installer/page.tsx", "src/app/quartiers/page.tsx", "src/app/restaurateurs/page.tsx", "src/components/PiedSite.tsx", "src/lib/cms/emplacements.ts", "src/lib/parametres/promesse-defauts.ts"];
verifier("Guinée : plus de Conakry comme périmètre dans les textes publics", publics.filter((p) => /Conakry/.test(lire(p))), []);
verifier("SF-09 : plus de « Le quartier d'abord » ni d'étape « Choisissez votre zone »", [lire("src/app/a-propos/page.tsx").includes("Le quartier d'abord"), lire("src/lib/cms/emplacements.ts").includes('defaut: "Choisissez votre zone"'), lire("src/app/comment-ca-marche/page.tsx").includes('titre: "Choisissez votre zone"')], [false, false, false]);

// SF-11 : un seul libellé, choisi par Malika le 30/11/2026 : « Référencer mon restaurant ».
const anciensLibelles = ["src/app/acces/page.tsx", "src/app/inscription/page.tsx", "src/app/inscription/layout.tsx", "src/app/restaurant/nouveau/page.tsx", "src/app/restaurateurs/page.tsx", "src/components/PiedSite.tsx", "src/app/a-propos/page.tsx", "src/app/connexion/page.tsx", "src/app/entrer/page.tsx", "src/app/SelecteurRole.tsx"]
  .filter((p) => /Demander à être référencé|Être référencé|Faire référencer|Inscrivez-le|Créer mon compte restaurateur/.test(lire(p)));
verifier("SF-11 : plus d'ancien libellé de référencement", anciensLibelles, []);
verifier("SF-11 : le libellé unique est en place", ["src/app/acces/page.tsx", "src/app/inscription/page.tsx", "src/components/PiedSite.tsx"].every((p) => lire(p).includes("Référencer mon restaurant")), true);

if (ko > 0) { console.log(`\n${ko} échec(s)`); process.exit(1); }
console.log("\nContrôles du lot SF (site) : tous passent.");
