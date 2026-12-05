import {
  SEUILS_PAR_DEFAUT,
  budgetValide,
  gammeAutomatique,
  gammeEffective,
  mediane,
  proposer,
  seuilsValides,
  type CandidatChoix,
  type ParametresChoix,
  POIDS_PAR_DEFAUT,
  classerQuestionnaire,
  estPriorite,
  messageAucuneProposition,
  momentRepas,
  poidsValides,
  tranchesBudget,
  type PropositionNotee,
} from "../../src/lib/decouverte/aide-choix";
import { distanceDroiteKm, zoneLaPlusProche } from "../../src/lib/decouverte/zone-proche";

let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) {
    ko++;
    console.log(`ECHEC ${nom}\n   obtenu : ${JSON.stringify(obtenu)}\n   attendu: ${JSON.stringify(attendu)}`);
  } else {
    console.log(`OK    ${nom}`);
  }
}

// --- gammes
verifier("gamme : bornes incluses", [25_000, 25_001, 50_000, 50_001, 100_000, 100_001].map((p) => gammeAutomatique(p)), ["economique", "intermediaire", "intermediaire", "haut_de_gamme", "haut_de_gamme", "premium"]);
verifier("gamme : sans prix, aucune gamme inventée", [gammeAutomatique(null), gammeAutomatique(0), gammeAutomatique(Number.NaN)], [null, null, null]);
verifier("gamme validée l'emporte", [gammeEffective("economique", "premium"), gammeEffective("economique", null), gammeEffective(null, null)], ["premium", "economique", null]);
verifier("seuils valides", [seuilsValides(SEUILS_PAR_DEFAUT), seuilsValides({ economiqueJusqua: 50_000, intermediaireJusqua: 40_000, hautDeGammeJusqua: 100_000 }), seuilsValides({ economiqueJusqua: 10.5, intermediaireJusqua: 40_000, hautDeGammeJusqua: 100_000 }), seuilsValides({ economiqueJusqua: 500, intermediaireJusqua: 40_000, hautDeGammeJusqua: 100_000 })], [true, false, false, false]);
verifier("budget valide", [budgetValide(40_000), budgetValide(1000), budgetValide(40_000.5), budgetValide("40000"), budgetValide(2_000_000)], [true, false, false, false, false]);
const ZONES = [
  { id: "kaporo", libelle: "Kaporo Centre", latitude: 9.60976, longitude: -13.64236 },
  { id: "sans", libelle: "Sans coordonnées", latitude: null, longitude: null },
  { id: "loin", libelle: "Loin", latitude: 10.5, longitude: -13.7 },
];
verifier("distance droite : un degré de latitude ≈ 111 km", [Math.round(distanceDroiteKm({ latitude: 9, longitude: -13 }, { latitude: 10, longitude: -13 }))], [111]);
verifier("zone la plus proche : trouvée, avec sa distance", [zoneLaPlusProche({ latitude: 9.612, longitude: -13.64 }, ZONES)?.zone.id, (zoneLaPlusProche({ latitude: 9.612, longitude: -13.64 }, ZONES)?.km ?? 99) < 1], ["kaporo", true]);
verifier("zone la plus proche : trop loin ou sans coordonnées -> aucune", [zoneLaPlusProche({ latitude: 9.661, longitude: -13.607 }, ZONES), zoneLaPlusProche({ latitude: 9.612, longitude: -13.64 }, [ZONES[1]])], [null, null]);
verifier("zone la plus proche : rayon réglable", [zoneLaPlusProche({ latitude: 9.661, longitude: -13.607 }, ZONES, 10)?.zone.id], ["kaporo"]);
verifier("médiane", [mediane([30, 10, 20]), mediane([10, 20, 30, 40]), mediane([5])], [20, 25, 5]);

// Les espaces des milliers en français sont des espaces insécables fines : on les normalise pour comparer.
const esp = (t: string) => t.replace(/\s/g, " ");

// --- propositions
const P: ParametresChoix = { budgetGnf: 40_000, rayonKm: 5, margeAuDessusPct: 25, max: 5 };
const c = (id: string, prixPlats: number[], extra: Partial<CandidatChoix> = {}): CandidatChoix => ({
  id,
  nom: id,
  ouvert: true,
  accepteCommandes: true,
  prixPlats,
  distanceKm: 2,
  memeZone: true,
  gamme: gammeAutomatique(mediane(prixPlats)),
  noteMoyenne: null,
  avisTotal: 0,
  ...extra,
});
const ids = (l: ReturnType<typeof proposer>) => l.map((x) => x.id);

verifier("tri du moins cher au plus huppé", ids(proposer([c("cher", [35_000, 60_000]), c("eco", [10_000, 20_000]), c("moyen", [25_000, 38_000])], P)), ["eco", "moyen", "cher"]);
verifier("fermé ou sans commandes exclu", ids(proposer([c("ferme", [10_000], { ouvert: false }), c("pause", [10_000], { accepteCommandes: false }), c("ok", [10_000])], P)), ["ok"]);
verifier("hors rayon exclu", ids(proposer([c("loin", [10_000], { distanceKm: 6 }), c("pres", [10_000], { distanceKm: 4.9 })], P)), ["pres"]);
verifier("sans distance : même zone seulement", ids(proposer([c("zone", [10_000], { distanceKm: null, memeZone: true }), c("ailleurs", [10_000], { distanceKm: null, memeZone: false })], P)), ["zone"]);
verifier("sans prix : exclu (budget invérifiable)", ids(proposer([c("vide", [])], P)), []);
verifier("distance depuis le centre du quartier : annoncée « environ »", [proposer([c("a", [10_000], { distanceKm: 1.4, distanceApprochee: true })], P)[0].raisons[0], proposer([c("b", [10_000], { distanceKm: 1.4 })], P)[0].raisons[0]], ["À environ 1,4 km de vous", "À 1,4 km de vous"]);
verifier("distance approchée sous 1 km : « à moins d'1 km », jamais « environ moins d'1 km »", [proposer([c("a", [10_000], { distanceKm: 0.6, distanceApprochee: true })], P)[0].raisons[0]], ["À moins d'1 km de vous"]);
verifier("trop cher exclu, un peu au-dessus gardé et placé après", proposer([c("trop", [60_000]), c("limite", [49_000]), c("ok", [30_000])], P).map((x) => [x.id, x.groupe]), [["ok", "dans_budget"], ["limite", "un_peu_au_dessus"]]);
verifier("dépassement exactement à la marge accepté (+25 % = 50 000)", ids(proposer([c("pile", [50_000])], P)), ["pile"]);
verifier("raison : distance, plats dans le budget, note", proposer([c("a", [10_000, 20_000, 90_000], { distanceKm: 1.26, noteMoyenne: 4.4, avisTotal: 12 })], P)[0].raisons.map(esp), ["À 1,3 km de vous", "2 plats dans votre budget, dès 10 000 GNF", "Noté 4,4 sur 12 avis"]);
verifier("raison : moins d'1 km", proposer([c("a", [10_000], { distanceKm: 0.4 })], P)[0].raisons[0], "À moins d'1 km de vous");
verifier("raison « au-dessus » chiffre l'écart", esp(proposer([c("a", [45_000])], P)[0].raisons[1]), "Plats dès 45 000 GNF, soit 5 000 GNF de plus que votre budget");

// plafond : l'éventail des gammes est conservé
const beaucoup = [
  ...["e1", "e2", "e3", "e4"].map((id, i) => c(id, [8_000 + i * 1000], { distanceKm: 1 + i * 0.1 })),
  c("i1", [30_000], { distanceKm: 2 }),
  c("h1", [38_000, 90_000], { distanceKm: 3 }),
];
const retenus = ids(proposer(beaucoup, { ...P, max: 3 }));
verifier("plafond : une proposition par gamme avant d'en doubler", retenus.length === 3 && retenus.includes("e1") && retenus.includes("i1") && retenus.includes("h1"), true);
verifier("plafond : résultat trié du moins cher au plus huppé", retenus, ["e1", "i1", "h1"]);
verifier("max respecté et jamais 0", [proposer(beaucoup, { ...P, max: 2 }).length, proposer(beaucoup, { ...P, max: 0 }).length], [2, 1]);
verifier("déterministe", JSON.stringify(proposer(beaucoup, P)) === JSON.stringify(proposer([...beaucoup].reverse(), P)), true);

// --- questionnaire (lot C5e)
verifier(
  "tranches de budget : tirées des seuils de la console, jamais figées",
  tranchesBudget({ economiqueJusqua: 20_000, intermediaireJusqua: 40_000, hautDeGammeJusqua: 80_000 }).map((t) => [t.cle, t.libelle.replace(/\u202f|\u00a0/g, " "), t.budgetGnf]),
  [["petit", "Jusqu'à 20 000 GNF", 20_000], ["moyen", "De 20 000 GNF à 40 000 GNF", 40_000], ["large", "Plus de 40 000 GNF", 1_000_000]]
);
verifier("tranches : suivent un changement de seuil", tranchesBudget(SEUILS_PAR_DEFAUT).map((t) => t.budgetGnf), [25_000, 50_000, 1_000_000]);
verifier(
  "moment du repas à l'heure de Conakry (UTC)",
  ["2026-12-05T07:00:00Z", "2026-12-05T12:20:00Z", "2026-12-05T16:00:00Z", "2026-12-05T20:00:00Z", "2026-12-05T02:00:00Z"].map((d) => momentRepas(new Date(d))),
  ["ce matin", "ce midi", "cet après-midi", "ce soir", "ce soir"]
);
verifier("poids valides", [poidsValides(POIDS_PAR_DEFAUT), poidsValides({ prix: 0, distance: 0, note: 0 }), poidsValides({ prix: 11, distance: 1, note: 1 }), poidsValides({ prix: 1.5, distance: 1, note: 1 }), poidsValides({ prix: 0, distance: 0, note: 1 })], [true, false, false, false, true]);
verifier("priorité reconnue", [estPriorite("prix"), estPriorite("note"), estPriorite("gamme"), estPriorite(null)], [true, true, false, false]);

const prop = (id: string, prixTypique: number, distanceKm: number | null, note: number | null, groupe: "dans_budget" | "un_peu_au_dessus" = "dans_budget"): PropositionNotee => ({
  id, nom: id, groupe, gamme: null, prixMin: prixTypique - 2_000, prixTypique, platsDansBudget: groupe === "dans_budget" ? 2 : 0, distanceKm, raisons: [], note,
});
const pool = [prop("cher-proche", 35_000, 0.4, 4.6), prop("pascher-loin", 22_000, 4, 4.1), prop("moyen", 28_000, 2, null), prop("au-dessus", 21_000, 0.3, 5, "un_peu_au_dessus")];
const idsQ = (l: { proposition: { id: string } }[]) => l.map((x) => x.proposition.id);
verifier("questionnaire : 3 propositions au plus, dans le budget d'abord", idsQ(classerQuestionnaire(pool, POIDS_PAR_DEFAUT, null, 3)).includes("au-dessus"), false);
verifier("questionnaire : priorité prix -> le moins cher en tête", idsQ(classerQuestionnaire(pool, POIDS_PAR_DEFAUT, "prix", 3))[0], "pascher-loin");
verifier("questionnaire : priorité distance -> le plus proche en tête", idsQ(classerQuestionnaire(pool, POIDS_PAR_DEFAUT, "distance", 3))[0], "cher-proche");
verifier("questionnaire : poids de la console respectés (note seule)", idsQ(classerQuestionnaire(pool, { prix: 0, distance: 0, note: 5 }, null, 1)), ["cher-proche"]);
verifier("questionnaire : poids invalides -> poids par défaut, pas de plantage", classerQuestionnaire(pool, { prix: 0, distance: 0, note: 0 }, "note", 3).length, 3);
verifier("questionnaire : max jamais 0, liste vide sans erreur", [classerQuestionnaire(pool, POIDS_PAR_DEFAUT, null, 0).length, classerQuestionnaire([], POIDS_PAR_DEFAUT, null, 3).length], [1, 0]);
verifier("questionnaire : au-dessus du budget seulement si rien dedans", idsQ(classerQuestionnaire([prop("au-dessus", 21_000, 0.3, 5, "un_peu_au_dessus"), prop("dedans", 39_000, 5, null)], POIDS_PAR_DEFAUT, "prix", 2)), ["dedans", "au-dessus"]);
const cl = classerQuestionnaire(pool, POIDS_PAR_DEFAUT, "distance", 3);
verifier("questionnaire : titres en clair", [cl[0].titre, cl.find((c) => c.proposition.id === "pascher-loin")?.titre], ["Le mieux placé", "Moins cher, un peu plus loin"]);
verifier("questionnaire : raison faite de faits", cl[0].raison.replace(/\u202f|\u00a0/g, " "), "2 plats dans votre budget, à moins d'1 km, noté 4,6 sur 5.");
verifier("questionnaire : raison sans distance ni note", classerQuestionnaire([prop("z", 20_000, null, null)], POIDS_PAR_DEFAUT, null, 1)[0].raison, "2 plats dans votre budget, dans votre zone.");
verifier("questionnaire : déterministe", JSON.stringify(classerQuestionnaire(pool, POIDS_PAR_DEFAUT, null, 3)) === JSON.stringify(classerQuestionnaire([...pool].reverse(), POIDS_PAR_DEFAUT, null, 3)), true);
verifier("questionnaire : budget passé -> la raison ne parle pas de « votre budget »", classerQuestionnaire([prop("z", 20_000, null, null)], POIDS_PAR_DEFAUT, null, 1, true)[0].raison.replace(/\u202f|\u00a0/g, " "), "Plats dès 18 000 GNF, dans votre zone.");
verifier("questionnaire : « mieux noté » seulement si les deux ont une note", classerQuestionnaire([prop("a", 20_000, 1, null), prop("b", 30_000, 3, 4.8)], { prix: 1, distance: 0, note: 0 }, null, 2)[1].titre, "Autre choix, un peu plus cher, un peu plus loin");
const diag = { restaurantsPublies: 3, ouvertsAuxCommandes: 3, dansLaZone: 2, avecPrix: 2, cuisineFiltree: false };
verifier(
  "aucune proposition : message honnête",
  [messageAucuneProposition({ ...diag, restaurantsPublies: 0, cuisineFiltree: true }, 5), messageAucuneProposition({ ...diag, dansLaZone: 0 }, 5), messageAucuneProposition(diag, 5)],
  ["Aucune adresse de cette cuisine n'est publiée pour le moment. Essayez « Peu importe ».", "Aucune adresse ouverte dans un rayon de 5 km ou dans cette zone.", "Les adresses ouvertes de cette zone dépassent ce budget. Essayez un budget un peu plus large."]
);

if (ko > 0) {
  console.log(`\n${ko} échec(s)`);
  process.exit(1);
}
