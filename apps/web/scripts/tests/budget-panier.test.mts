import { bilanBudget, lireBudget } from "../../src/lib/panier/budget.ts";

let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) { ko++; console.error("ÉCHEC", nom, obtenu); }
}
const n = (s: string | null | undefined) => (s ?? "").replace(/[\u202f\u00a0]/g, " ");
const budget = { budgetGnf: 60000, quartierId: "q", quartierNom: "Kipé" };
const yassa = { cle: "y", nom: "Poulet yassa", prixUnitaireGnf: 48500, quantite: 1 };
const alloco = { cle: "a", nom: "Alloco", prixUnitaireGnf: 13500, quantite: 1 };
const ok = { statut: "ok" as const, fraisGnf: 10000 };

const tient = bilanBudget([yassa], budget, ok);
verifier("tout tient", [tient.depasse, n(tient.texte), tient.retrait], [false, "58 500 GNF livraison à Kipé comprise : il vous reste 1 500 GNF", null]);
const trop = bilanBudget([yassa, alloco], budget, ok);
verifier("dépassement", n(trop.texte), "72 000 GNF livraison à Kipé comprise : vous dépassez de 12 000 GNF");
verifier("on retire ce qui sacrifie le moins", [trop.retrait?.nom, trop.retrait?.totalGnf], ["Alloco", 58500]);
verifier("trop cher même à emporter", trop.emporter, null);
verifier("à emporter proposé", n(bilanBudget([yassa], { ...budget, budgetGnf: 50000 }, ok).emporter), "Ou à emporter : 48 500 GNF, il vous reste 1 500 GNF");
verifier("jamais vider le panier", bilanBudget([yassa], { ...budget, budgetGnf: 30000 }, ok).retrait, null);
verifier("pas de livraison", n(bilanBudget([yassa], budget, { statut: "aucune" }).texte), "Pas de livraison à Kipé. À emporter 48 500 GNF : il vous reste 11 500 GNF");
verifier("livraison inconnue : jamais comptée", n(bilanBudget([yassa], budget, { statut: "inconnu" }).texte), "Plats 48 500 GNF, sans la livraison : il vous reste 11 500 GNF");
verifier("budget illisible", [lireBudget(null), lireBudget("{"), lireBudget('{"budgetGnf":-1}')], [null, null, null]);
verifier("budget relu", lireBudget('{"budgetGnf":50000}'), { budgetGnf: 50000, quartierId: null, quartierNom: null });
if (ko > 0) process.exit(1);
console.log("budget du panier : tout passe");
