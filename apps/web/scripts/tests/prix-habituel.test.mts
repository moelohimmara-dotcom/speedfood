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

const R = { minPrix: 5, minAdresses: 3, ecartPermille: 100 };
const KIPE = { quartierId: "kipe", communeId: "ratoma", quartierNom: "Kipé", communeNom: "Ratoma" };
let n = 0;
const o = (prix: number, resto: string, format: string | null = "demi", quartier = "kipe", commune = "ratoma", extra: Partial<OffrePourPrixHabituel> = {}): OffrePourPrixHabituel => ({
  niveau: "exact", article: { id: `a${++n}`, prixGnf: prix, format, formatQuantite: null }, restaurant: { id: resto, quartierId: quartier, communeId: commune }, ...extra,
});

verifier("médiane impaire, paire arrondie, vide", [mediane([3, 1, 2]), mediane([40000, 55000]), mediane([])], [2, 47500, null]);

const cinqDemi = [o(40000, "a"), o(50000, "b"), o(55000, "c"), o(60000, "a"), o(55000, "b")];
const h = prixHabituels(cinqDemi, KIPE, R);
verifier("quartier : 5 prix, 3 adresses = médiane publiée", h.get("demi"), { cle: "demi", libelleFormat: "demi", medianeGnf: 55000, portee: "quartier", nbPrix: 5, nbAdresses: 3 });

const quatre = cinqDemi.slice(0, 4);
verifier("quartier : 4 prix seulement = pas de médiane, chiffres gardés", prixHabituels(quatre, KIPE, R).get("demi"), { cle: "demi", libelleFormat: "demi", medianeGnf: null, portee: null, nbPrix: 4, nbAdresses: 3 });

const deuxAdresses = [o(40000, "a"), o(50000, "b"), o(55000, "a"), o(60000, "b"), o(55000, "a")];
verifier("quartier : 5 prix mais 2 adresses = pas de médiane", prixHabituels(deuxAdresses, KIPE, R).get("demi")?.medianeGnf, null);

const commune = [...quatre, o(45000, "d", "demi", "taouyah"), o(70000, "e", "demi", "taouyah")];
verifier("commune en repli quand le quartier ne suffit pas", (({ medianeGnf, portee, nbPrix }) => ({ medianeGnf, portee, nbPrix }))(prixHabituels(commune, KIPE, R).get("demi")!), { medianeGnf: 52500, portee: "commune", nbPrix: 6 });

const melange = [...cinqDemi, o(120000, "x", "entier"), o(15000, "y", null)];
const hm = prixHabituels(melange, KIPE, R);
verifier("formats séparés : l'entier ne touche pas la médiane du demi, sans format ignoré", [hm.get("demi")?.medianeGnf, hm.get("entier")?.medianeGnf, hm.size], [55000, null, 2]);
verifier("voisins et suggestions écartés", prixHabituels([...quatre, o(1000, "z", "demi", "kipe", "ratoma", { voisin: true }), o(1000, "w", "demi", "kipe", "ratoma", { niveau: "similaire" })], KIPE, R).get("demi")?.medianeGnf, null);
verifier("orthographe proche écartée (on ne compare que le même plat)", prixHabituels([...quatre, o(1000, "y", "demi", "kipe", "ratoma", { niveau: "proche" })], KIPE, R).get("demi")?.medianeGnf, null);
verifier("sans zone : aucun prix habituel", prixHabituels(cinqDemi, null, R).size, 0);

verifier("signaux : 10 % sous = bon prix, 10 % au-dessus = plus cher, entre = habituel", [
  signalPrix(o(49500, "q"), h, R), signalPrix(o(60500, "q"), h, R), signalPrix(o(52000, "q"), h, R), signalPrix(o(49501, "q"), h, R),
], [{ type: "bon_prix", ecartGnf: 5500 }, { type: "plus_cher", ecartGnf: 5500 }, { type: "habituel" }, { type: "habituel" }]);
verifier("signal : sans format, ou format sans médiane = rien", [signalPrix(o(30000, "q", null), h, R), signalPrix(o(30000, "q", "entier"), hm, R)], [null, null]);
verifier("format principal : celui qui a une médiane d'abord", formatPrincipal(hm)?.cle, "demi");

if (ko > 0) {
  console.log(`\n${ko} échec(s).`);
  process.exit(1);
}
console.log("\nPrix habituel vérifié.");
