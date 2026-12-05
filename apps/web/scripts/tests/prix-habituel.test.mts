import { nomDeComparaison } from "../../src/lib/menu/formats-plats";
import { formatPrincipal, mediane, prixHabituels, signalPrix, type OffrePourPrixHabituel } from "../../src/lib/menu/prix-habituel";

/** Prix habituel et signaux (lot C4b) : même plat, même format, assez de prix et d'adresses, sinon rien. */

let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) {
    ko++;
    console.log(`ECHEC ${nom}\n   obtenu : ${JSON.stringify(obtenu)}\n   attendu: ${JSON.stringify(attendu)}`);
  } else {
    console.log(`OK    ${nom}`);
  }
}

const PB = "poulet braise|demi";
const R = { minPrix: 5, minAdresses: 3, ecartPermille: 100 };
const KIPE = { quartierId: "kipe", communeId: "ratoma", quartierNom: "Kipé", communeNom: "Ratoma" };
let n = 0;
const o = (prix: number, resto: string, format: string | null = "demi", quartier = "kipe", commune = "ratoma", extra: Partial<OffrePourPrixHabituel> = {}): OffrePourPrixHabituel => ({
  niveau: "exact", article: { id: `a${++n}`, nom: "Poulet braisé", prixGnf: prix, format, formatQuantite: null }, restaurant: { id: resto, quartierId: quartier, communeId: commune }, ...extra,
});

verifier("médiane impaire, paire arrondie, vide", [mediane([3, 1, 2]), mediane([40000, 55000]), mediane([])], [2, 47500, null]);

const cinqDemi = [o(40000, "a"), o(50000, "b"), o(55000, "c"), o(60000, "a"), o(55000, "b")];
const h = prixHabituels(cinqDemi, KIPE, R);
verifier("quartier : 5 prix, 3 adresses = médiane publiée", h.get(PB), { cle: PB, nomPlat: "Poulet braisé", libelleFormat: "demi", medianeGnf: 55000, portee: "quartier", nbPrix: 5, nbAdresses: 3 });

const quatre = cinqDemi.slice(0, 4);
verifier("quartier : 4 prix seulement = pas de médiane, chiffres gardés", prixHabituels(quatre, KIPE, R).get(PB), { cle: PB, nomPlat: "Poulet braisé", libelleFormat: "demi", medianeGnf: null, portee: null, nbPrix: 4, nbAdresses: 3, commune: { nbPrix: 4, nbAdresses: 3 } });

const deuxAdresses = [o(40000, "a"), o(50000, "b"), o(55000, "a"), o(60000, "b"), o(55000, "a")];
verifier("quartier : 5 prix mais 2 adresses = pas de médiane", prixHabituels(deuxAdresses, KIPE, R).get(PB)?.medianeGnf, null);

const commune = [...quatre, o(45000, "d", "demi", "taouyah"), o(70000, "e", "demi", "taouyah")];
verifier("commune en repli quand le quartier ne suffit pas", (({ medianeGnf, portee, nbPrix }) => ({ medianeGnf, portee, nbPrix }))(prixHabituels(commune, KIPE, R).get(PB)!), { medianeGnf: 52500, portee: "commune", nbPrix: 6 });

const melange = [...cinqDemi, o(120000, "x", "entier"), o(15000, "y", null)];
const hm = prixHabituels(melange, KIPE, R);
verifier("formats séparés : l'entier ne touche pas la médiane du demi, sans format ignoré", [hm.get(PB)?.medianeGnf, hm.get("poulet braise|entier")?.medianeGnf, hm.size], [55000, null, 2]);
verifier("voisins et suggestions écartés", prixHabituels([...quatre, o(1000, "z", "demi", "kipe", "ratoma", { voisin: true }), o(1000, "w", "demi", "kipe", "ratoma", { niveau: "similaire" })], KIPE, R).get(PB)?.medianeGnf, null);
verifier("orthographe proche écartée (on ne compare que le même plat)", prixHabituels([...quatre, o(1000, "y", "demi", "kipe", "ratoma", { niveau: "proche" })], KIPE, R).get(PB)?.medianeGnf, null);
verifier("sans zone : aucun prix habituel", prixHabituels(cinqDemi, null, R).size, 0);

verifier("signaux : 10 % sous = bon prix, 10 % au-dessus = plus cher, entre = habituel", [
  signalPrix(o(49500, "q"), h, R), signalPrix(o(60500, "q"), h, R), signalPrix(o(52000, "q"), h, R), signalPrix(o(49501, "q"), h, R),
], [{ type: "bon_prix", ecartGnf: 5500 }, { type: "plus_cher", ecartGnf: 5500 }, { type: "habituel" }, { type: "habituel" }]);
verifier("signal : sans format, ou format sans médiane = rien", [signalPrix(o(30000, "q", null), h, R), signalPrix(o(30000, "q", "entier"), hm, R)], [null, null]);
verifier("format principal : celui qui a une médiane d'abord", formatPrincipal(hm)?.cle, PB);

verifier("nom de comparaison : formats, quantités et petits mots retirés", [nomDeComparaison("Demi-poulet braisé"), nomDeComparaison("Poulet braisé (entier)"), nomDeComparaison("Jus de bissap 50 cl"), nomDeComparaison("Sandwich au poulet")], ["poulet braise", "poulet braise", "jus bissap", "sandwich poulet"]);
verifier("nom de comparaison : pluriels, « x2 », noms génériques", [nomDeComparaison("Poulets braisés"), nomDeComparaison("Brochettes"), nomDeComparaison("Jus 25 cl x2"), nomDeComparaison("Plat du jour"), nomDeComparaison("Menu"), nomDeComparaison("Riz"), nomDeComparaison("Pâtes"), nomDeComparaison("Pâtés"), nomDeComparaison("Brochettes x 2")], ["poulet braise", "brochette", "jus", "", "", "riz", "pates", "pate", "brochette"]);

// Contre-expertise : la recherche « poulet » trouve aussi pizza, sandwich, riz gras (description) ; chacun reste dans son groupe.
const nomme = (nom: string, prix: number, resto: string) => o(prix, resto, "demi", "kipe", "ratoma", { article: { id: `a${++n}`, nom, prixGnf: prix, format: "demi", formatQuantite: null } });
const poulet = [...cinqDemi, nomme("Pizza poulet", 90000, "a"), nomme("Pizza poulet", 95000, "b"), nomme("Sandwich au poulet", 20000, "c"), nomme("Riz gras", 30000, "d")];
const hp = prixHabituels(poulet, KIPE, R);
verifier("plats différents jamais mélangés : la médiane du poulet braisé ne bouge pas", [hp.get(PB)?.medianeGnf, hp.get("pizza poulet|demi")?.medianeGnf, hp.size], [55000, null, 4]);
verifier("pizza sans médiane de son plat : aucun signal", signalPrix(poulet[5], hp, R), null);
const ailleurs = [...cinqDemi, o(90000, "z", "entier", "kaloum-centre", "kaloum", { article: { id: "loin", nom: "Poulet", prixGnf: 90000, format: "entier", formatQuantite: null } })];
const hai = prixHabituels(ailleurs, KIPE, R);
verifier("plat sans aucun prix dans la zone : écarté, le résumé garde la médiane publiée", [hai.has("poulet|entier"), formatPrincipal(hai, "poulet")?.cle], [false, PB]);
verifier("résumé : le plat dont le nom est la recherche d'abord", formatPrincipal(hp, "Poulet braisé")?.cle, PB);

const doublon = [o(40000, "a"), o(40000, "a"), o(50000, "b"), o(55000, "c"), o(60000, "a")];
verifier("même prix en double chez un établissement : compté une fois", prixHabituels(doublon, KIPE, R).get(PB)?.nbPrix, 4);
const promo = [...quatre, o(20000, "d", "demi", "kipe", "ratoma", { article: { id: "promo", nom: "Poulet braisé", prixGnf: 20000, prixNormalGnf: 55000, format: "demi", formatQuantite: null } })];
const hpr = prixHabituels(promo, KIPE, R);
verifier("promotion : la médiane prend le prix normal, le signal le prix payé", [hpr.get(PB)?.medianeGnf, signalPrix(promo[4], hpr, R)?.type], [55000, "bon_prix"]);

if (ko > 0) {
  console.log(`\n${ko} échec(s).`);
  process.exit(1);
}
console.log("\nPrix habituel vérifié.");
