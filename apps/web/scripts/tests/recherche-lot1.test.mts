import { readFileSync } from "node:fs";
import { join } from "node:path";
import { affinite, clePhonetique, facettesDe, proximite, FAMILLES_PLATS } from "../../src/lib/menu/equivalences-plats";
import { construireIndex, preparerRequete, rechercherArticles } from "../../src/lib/menu/recherche-articles";
import { chercherOffres, distinctionsOffres, messagePlatAbsent, preparerCatalogueOffres, sansOffreDuPlat, teteCoteACote } from "../../src/lib/menu/offres-recherche";

/** Lot 1 de la recherche (01/12/2026) : équivalences culinaires, plat demandé partout, côte à côte en tête, journal anonyme. */
let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) { ko++; console.log(`ECHEC ${nom}\n   obtenu : ${JSON.stringify(obtenu)}\n   attendu: ${JSON.stringify(attendu)}`); }
  else console.log(`OK    ${nom}`);
}
const racine = process.env.SPEEDFOOD_RACINE ?? join(import.meta.dirname, "..", "..");
const lire = (chemin: string) => readFileSync(join(racine, chemin), "utf8");

// Clé phonétique et facettes.
verifier("phonétique : foufou = fufu", clePhonetique("foufou"), clePhonetique("fufu"));
verifier("phonétique : plakali = placali", clePhonetique("plakali"), clePhonetique("placali"));
verifier("facettes : foutou sauce graine au poulet", facettesDe("Foutou sauce graine au poulet"), { base: ["foutou"], sauce: ["graine"], proteine: ["poulet"] });
verifier("facettes : « tô » ne se lit pas dans « tomate »", facettesDe("Riz sauce tomate").base, ["riz"]);
verifier("facettes : igname pilée avant igname", facettesDe("Igname pilée sauce arachide").base, ["igname-pilee"]);
verifier("affinité symétrique foutou/tô", [affinite("base", "foutou", "to"), affinite("base", "to", "foutou")], [0.8, 0.8]);
verifier("affinité grande famille (foutou/riz) = 0,4", affinite("base", "foutou", "riz"), 0.4);
verifier("foutou ne ramène pas un burger au poulet", proximite(facettesDe("foutou poulet"), facettesDe("Burger poulet")), 0);

// Moteur d'articles.
const noms = ["Foutou sauce graine", "Foufou sauce graine", "Tô de maïs sauce gombo", "Placali sauce kopé", "Attiéké poisson braisé", "Riz sauce tomate", "Burger poulet", "Riz sauce arachide"];
const index = construireIndex(noms.map((nom, i) => ({ id: String(i), restaurantId: "r", nom, description: "" })));
const chercher = (q: string) => rechercherArticles(preparerRequete(q)!, index, 20).map((x) => ({ nom: x.article.nom, niveau: x.niveau, voisin: Boolean(x.voisin) }));
const foutouBanane = chercher("foutou banane");
verifier("« foutou banane » : le foutou d'abord (même plat, autre variante)", foutouBanane[0], { nom: "Foutou sauce graine", niveau: "proche", voisin: false });
verifier("« foutou banane » : foufou, tô et placali en plats voisins", ["Foufou sauce graine", "Tô de maïs sauce gombo", "Placali sauce kopé"].every((n) => foutouBanane.some((x) => x.nom === n && x.voisin)), true);
verifier("« foutou banane » : jamais de burger", foutouBanane.some((x) => x.nom === "Burger poulet"), false);
verifier("« foutou » ne confond plus le foufou par faute de frappe", chercher("foutou").find((x) => x.nom === "Foufou sauce graine")?.voisin, true);
verifier("« tô » ne trouve plus la sauce tomate comme plat exact", chercher("tô").some((x) => x.nom === "Riz sauce tomate" && x.niveau === "exact"), false);
verifier("« acheke » = attiéké (même plat)", chercher("acheke")[0], { nom: "Attiéké poisson braisé", niveau: "proche", voisin: false });
verifier("« mafé » = riz sauce arachide (même plat)", chercher("mafé")[0], { nom: "Riz sauce arachide", niveau: "proche", voisin: false });

const bruit = construireIndex([
  { id: "f", restaurantId: "r", nom: "Poisson au four sauce tomate", description: "Poisson cuit au four, sauce tomate." },
  { id: "b", restaurantId: "r", nom: "Banane caramélisée", description: "" },
]);
verifier("« foutou » ne trouve plus « cuit au four », ni la banane caramélisée pour « foutou banane »", rechercherArticles(preparerRequete("foutou banane")!, bruit, 20).length, 0);

// Offres : plat demandé partout, côte à côte, distinctions, message.
const restaurants = [
  { id: "loin", nom: "Chez Awa", lieu: "Kaloum", quartierId: "kaloum", communeId: "c1", ouvert: true, accepteCommandes: true, latitude: 9.51, longitude: -13.71, zones: [{ communeId: "c1", quartierId: "kaloum", fraisGnf: 5000 }] },
  { id: "pres", nom: "Maquis Kipé", lieu: "Kipé", quartierId: "kipe", communeId: "c2", ouvert: true, accepteCommandes: true, latitude: 9.62, longitude: -13.62, zones: [{ communeId: "c2", quartierId: "kipe", fraisGnf: 3000 }] },
  { id: "loin2", nom: "Le Foutou d'Or", lieu: "Matam", quartierId: "matam", communeId: "c3", ouvert: true, accepteCommandes: true, latitude: 9.55, longitude: -13.67, zones: [] },
];
const articles = [
  { id: "a1", restaurantId: "loin", nom: "Foutou banane sauce graine", prixGnf: 45000, disponibilite: "disponible" as const },
  { id: "a3", restaurantId: "loin2", nom: "Foutou banane", prixGnf: 38000, disponibilite: "disponible" as const },
  { id: "a2", restaurantId: "pres", nom: "Foufou sauce graine", prixGnf: 35000, disponibilite: "disponible" as const },
];
const catalogue = preparerCatalogueOffres(articles, restaurants);
const repere = { quartierId: "kipe", communeId: "c2", nom: "Kipé" };
const r = chercherOffres("foutou banane", catalogue, { repere, origine: { latitude: 9.62, longitude: -13.62 }, maintenant: new Date("2026-12-01T12:00:00Z") });
verifier("le plat demandé loin passe avant le plat voisin proche", r.offres.map((o) => o.article.id).slice(-1), ["a2"]);
const duo = teteCoteACote(r.offres, true);
verifier("côte à côte : plat demandé (loin) et plat voisin près de vous", duo ? [duo.demande.niveau !== "similaire", duo.presDeVous.article.id, Boolean(duo.presDeVous.voisin)] : null, [true, "a2", true]);
verifier("côte à côte : rien sans quartier", teteCoteACote(r.offres, false), null);
verifier("distinctions : le moins cher parmi les offres du plat", distinctionsOffres(r.offres).get("a3")?.includes("Le moins cher"), true);
verifier("distinctions : jamais pour un plat voisin", distinctionsOffres(r.offres).has("a2"), false);
verifier("message : rien quand le plat existe", messagePlatAbsent(r.offres, "foutou banane"), null);
const sansFoutou = preparerCatalogueOffres(articles.filter((a) => a.id === "a2"), restaurants);
const r2 = chercherOffres("foutou banane", sansFoutou, { repere });
verifier("plat absent : message et plats voisins", [messagePlatAbsent(r2.offres, "foutou banane"), r2.offres.map((o) => o.article.id)], ["Pas de « foutou banane » disponible pour le moment. Voici des plats proches, dans tous les quartiers.", ["a2"]]);
verifier("plat absent : noté au journal", sansOffreDuPlat(r2.offres), true);
const epuise = preparerCatalogueOffres([{ ...articles[0], disponibilite: "epuise" as const }, articles[2]], restaurants);
verifier("plat épuisé partout : message dédié", messagePlatAbsent(chercherOffres("foutou banane", epuise, { repere }).offres, "foutou banane"), "« foutou banane » est épuisé partout pour le moment. Voici des plats proches.");

// Familles en images, page et journal.
verifier("familles : chacune a une recherche", FAMILLES_PLATS.every((f) => f.q.length >= 2), true);
const page = lire("src/app/recherche/page.tsx");
verifier("page : côte à côte en tête", page.includes("teteCoteACote(") && page.includes("Ce que vous cherchez"), true);
verifier("page : journal après la réponse", page.includes("after(() => noterRechercheSansOffre("), true);
verifier("accueil : familles en images", lire("src/components/accueil/AccueilAccroche.tsx").includes("<FamillesPlats"), true);
const migration = lire("../../supabase/migrations/20261201120000_recherches_sans_offre.sql");
verifier("journal : aucune donnée personnelle (ni compte ni IP)", /user_id|utilisateur|adresse_ip|ip_address/i.test(migration.replace(/--.*$/gm, "")), false);
verifier("journal : table fermée, écrite par le serveur seul (aucune fonction privilégiée ouverte aux visiteurs)", migration.includes("enable row level security") && migration.includes("revoke all on function public.fn_noter_recherche_sans_offre(text, uuid) from anon, authenticated;") && migration.includes("grant execute on function public.fn_noter_recherche_sans_offre(text, uuid) to service_role;") && !migration.includes("security definer"), true);

if (ko > 0) { console.log(`\n${ko} échec(s)`); process.exit(1); }
console.log("\nLot 1 de la recherche : tous les contrôles passent.");
