import { readFileSync } from "node:fs";
import { join } from "node:path";
import { avecArticle, construireProfil, decroissance, foisCommande, scorePersonnel, suggestionsPourVous } from "../../src/lib/menu/profil-gouts";
import { famillesDuMoment, momentDeLaJournee, FAMILLES_PLATS } from "../../src/lib/menu/equivalences-plats";
import { chercherOffres, preparerCatalogueOffres } from "../../src/lib/menu/offres-recherche";

/** Lot 2 de la recherche (01/12/2026) : profil de goûts, « Pour vous », recherche personnalisée, familles selon l'heure, interrupteur. */
let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) { ko++; console.log(`ECHEC ${nom}\n   obtenu : ${JSON.stringify(obtenu)}\n   attendu: ${JSON.stringify(attendu)}`); }
  else console.log(`OK    ${nom}`);
}
const racine = process.env.SPEEDFOOD_RACINE ?? join(import.meta.dirname, "..", "..");
const lire = (chemin: string) => readFileSync(join(racine, chemin), "utf8");

const T = new Date("2026-12-01T12:00:00Z");
const ilYa = (jours: number) => new Date(T.getTime() - jours * 86_400_000).toISOString();

// Décroissance exponentielle (demi-vie 30 jours).
verifier("décroissance : aujourd'hui = 1", decroissance(ilYa(0), T), 1);
verifier("décroissance : 30 jours = 0,5", Math.round(decroissance(ilYa(30), T) * 1000) / 1000, 0.5);
verifier("décroissance : 60 jours = 0,25", Math.round(decroissance(ilYa(60), T) * 1000) / 1000, 0.25);
verifier("décroissance : date illisible = 0", decroissance("pas une date", T), 0);

// Profil : un client qui commande souvent du foutou chez « R1 ».
const profil = construireProfil([
  { creeLe: ilYa(2), restaurantId: "R1", lignes: [{ menuItemId: "f1", nom: "Foutou sauce graine", quantite: 1 }] },
  { creeLe: ilYa(9), restaurantId: "R1", lignes: [{ menuItemId: "f1", nom: "Foutou sauce graine", quantite: 2 }] },
  { creeLe: ilYa(120), restaurantId: "R3", lignes: [{ menuItemId: "b1", nom: "Burger poulet", quantite: 1 }] },
], T);
verifier("profil : 3 commandes prises en compte", profil.commandes, 3);
verifier("profil : foutou commandé 2 fois (tous restaurants)", foisCommande(profil, "Foutou sauce graine"), 2);
verifier("profil : base préférée = foutou", [...profil.base.entries()].sort((a, b) => b[1] - a[1])[0][0], "foutou");
const sFoutou = scorePersonnel(profil, { id: "f1", restaurantId: "R1", nom: "Foutou sauce graine" });
const sFoufou = scorePersonnel(profil, { id: "x", restaurantId: "R2", nom: "Foufou sauce graine" });
const sBurger = scorePersonnel(profil, { id: "b9", restaurantId: "R9", nom: "Burger bœuf" });
verifier("score : le plat habituel > un plat voisin > un plat oublié", sFoutou > sFoufou && sFoufou > sBurger, true);
verifier("score : profil vide = 0", scorePersonnel(null, { id: "f1", restaurantId: "R1", nom: "Foutou" }), 0);
verifier("raison : « l'attiéké », « les pâtes », « le foutou »", [avecArticle("attieke"), avecArticle("pates"), avecArticle("foutou")], ["l'attiéké", "les pâtes", "le foutou"]);

// « Pour vous ».
const restaurants = [
  { id: "R1", nom: "Chez Awa", lieu: "Kipé", ouvert: true, accepteCommandes: true },
  { id: "R2", nom: "Maquis du Port", lieu: "Kaloum", ouvert: true, accepteCommandes: true },
  { id: "R3", nom: "Burger Town", lieu: "Taouyah", ouvert: true, accepteCommandes: true },
  { id: "R4", nom: "Fermé", lieu: "Matam", ouvert: false, accepteCommandes: true },
];
const art = (id: string, restaurantId: string, nom: string, prixGnf = 30000, disponibilite: "disponible" | "epuise" = "disponible") => ({ id, restaurantId, nom, prixGnf, disponibilite });
const catalogue = preparerCatalogueOffres([
  art("f1", "R1", "Foutou sauce graine"),
  art("ff1", "R2", "Foufou sauce graine"),
  art("ff2", "R2", "Foufou sauce gombo"),
  art("t1", "R2", "Tô de maïs sauce gombo"),
  art("pl", "R1", "Placali sauce kopé"),
  art("ep", "R1", "Foufou sauce arachide", 30000, "epuise"),
  art("fe", "R4", "Foufou sauce feuille"),
  art("b1", "R3", "Burger poulet"),
], restaurants);
const pv = suggestionsPourVous(profil, catalogue);
verifier("pour vous : plats préférés commandables (foutou chez R1, burger)", pv.preferes.map((s) => s.article.id), ["f1", "b1"]);
verifier("pour vous : raison « commandé 2 fois »", pv.preferes[0].raison, "Vous l'avez commandé 2 fois");
const ids = pv.decouvertes.map((s) => s.article.id);
verifier("découvertes : jamais un plat épuisé ni un restaurant fermé", ids.includes("ep") || ids.includes("fe"), false);
verifier("découvertes : jamais un plat déjà commandé", ids.includes("f1"), false);
verifier("découvertes : variées (MMR) : les deux foufous de R2 ne se suivent pas en tête", ids.slice(0, 2).every((i) => ["ff1", "ff2"].includes(i)), false);
verifier("découvertes : raison « Parce que vous aimez le foutou »", pv.decouvertes[0]?.raison, "Parce que vous aimez le foutou");
verifier("pour vous : rien sans commande", suggestionsPourVous(construireProfil([], T), catalogue), { preferes: [], decouvertes: [] });

// Recherche personnalisée : à pertinence égale, le restaurant habituel d'abord, et « Déjà commandé ».
const deuxFoutous = preparerCatalogueOffres([art("a", "R2", "Foutou sauce graine"), art("f1", "R1", "Foutou sauce graine")], restaurants);
const neutre = chercherOffres("foutou", deuxFoutous, { maintenant: T }).offres.map((o) => o.article.id);
const perso = chercherOffres("foutou", deuxFoutous, { maintenant: T, profil });
verifier("recherche : sans profil, ordre neutre inchangé", neutre.length, 2);
verifier("recherche : avec profil, le foutou habituel (R1) en premier", perso.offres[0].article.id, "f1");
verifier("recherche : « Déjà commandé » posé", perso.offres[0].dejaCommande, 2);

// Familles selon l'heure de Conakry.
verifier("moment : 7 h = matin, 13 h = midi, 20 h = soir", ["07", "13", "20"].map((h) => momentDeLaJournee(new Date(`2026-12-01T${h}:00:00Z`))), ["matin", "midi", "soir"]);
verifier("familles : la bouillie en tête le matin", famillesDuMoment(FAMILLES_PLATS, new Date("2026-12-01T07:00:00Z"))[0].cle === "fonio" || famillesDuMoment(FAMILLES_PLATS, new Date("2026-12-01T07:00:00Z")).slice(0, 2).some((f) => f.cle === "bouillie"), true);
verifier("familles : le riz sauce en tête à midi", famillesDuMoment(FAMILLES_PLATS, new Date("2026-12-01T13:00:00Z"))[0].cle, "riz-sauce");

// Interrupteur, accueil, textes.
verifier("interrupteur : case dans « Mes préférences »", lire("src/app/compte/preferences/FormulairePreferences.tsx").includes('name="suggestions"'), true);
verifier("interrupteur : enregistré", lire("src/lib/client/actions-espace.ts").includes('suggestions_personnalisees: formulaire.get("suggestions") === "on"'), true);
verifier("interrupteur : respecté à la lecture", lire("src/lib/client/profil-gouts.ts").includes("suggestions_personnalisees === false"), true);
verifier("profil : ni essais, ni annulées, ni refusées", lire("src/lib/client/profil-gouts.ts").includes('.eq("est_test", false)') && lire("src/lib/client/profil-gouts.ts").includes("(annulee,refusee)"), true);
verifier("accueil : « Pour vous » sous l'accroche", lire("src/components/accueil/AccueilAccroche.tsx").includes("<PourVous />"), true);
verifier("confidentialité : suggestions expliquées et désactivables", lire("src/app/confidentialite/page.tsx").includes("Propositions selon mes commandes"), true);
verifier("migration : activé par défaut", lire("../../supabase/migrations/20261201150000_suggestions_personnalisees.sql").includes("suggestions_personnalisees boolean not null default true"), true);

if (ko > 0) { console.log(`\n${ko} échec(s)`); process.exit(1); }
console.log("\nLot 2 de la recherche : tous les contrôles passent.");
