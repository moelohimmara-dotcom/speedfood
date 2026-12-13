import assert from "node:assert/strict";
import { prixDuMoment } from "../../src/lib/site/prix-du-moment";

const a = (restaurantId: string, nom: string, prixGnf: number, photo = `https://x/demo/photos/${encodeURIComponent(nom)}.jpg`, aConfirmer = false) => ({ restaurantId, nom, prixGnf, disponible: true, photo, aConfirmer });
const articles = [
  a("1", "Riz gras", 20000), a("2", "riz gras", 30000), a("3", "Riz gras", 40000),
  a("1", "Poulet braisé alloco", 50000), a("2", "Poulet braisé alloco", 45000), a("3", "Poulet braisé alloco", 60000),
  a("1", "Soda orange", 6000), a("2", "Soda orange", 6000), a("3", "Soda orange", 5000),
  a("1", "Brochettes", 15000), a("2", "Brochettes", 20000),
];
const lieu = (id: string) => ({ "1": "Kipé", "2": "Matam", "3": "Ratoma" })[id] ?? null;
const sans = prixDuMoment(articles, lieu, null, null);
assert.deepEqual(sans.map((c) => c.nom), ["Poulet braisé alloco", "Riz gras"], "ni boisson, ni plat à moins de 3 adresses");
const riz = sans.find((c) => c.nom === "Riz gras")!;
assert.deepEqual([riz.miniGnf, riz.maxiGnf, riz.adresses, riz.ou, riz.totalGnf, riz.dansBudget], [20000, 40000, 3, "Kipé", null, null]);

const frais = (id: string) => (id === "1" ? 10000 : id === "2" ? 15000 : null);
const livre = prixDuMoment(articles, lieu, frais, 40000);
const rizLivre = livre.find((c) => c.nom === "Riz gras")!;
assert.deepEqual([rizLivre.totalGnf, rizLivre.fraisGnf, rizLivre.dansBudget, rizLivre.retenuGnf], [30000, 10000, true, 20000], "la livraison compte");
assert.equal(livre.find((c) => c.nom === "Poulet braisé alloco")!.dansBudget, false, "55 000 > 40 000");
assert.equal(livre[0].nom, "Riz gras", "ce qui tient dans le budget passe en premier");

const rien = prixDuMoment(articles, lieu, () => null, 40000);
assert.ok(rien.every((c) => c.totalGnf === null && c.dansBudget === false), "aucune adresse ne livre : jamais « dans le budget »");
const sansQuartier = prixDuMoment(articles, lieu, null, 25000);
assert.equal(sansQuartier.find((c) => c.nom === "Riz gras")!.dansBudget, true, "sans quartier : prix seul, la page dit « hors livraison »");

const memePhoto = prixDuMoment([...articles.filter((x) => x.nom === "Riz gras"), ...["1", "2", "3"].map((id) => a(id, "Attiéké", 10000, "https://x/demo/photos/Riz%20gras.jpg"))], lieu, null, null);
assert.equal(memePhoto.length, 1, "une photo ne sert qu'une fois");
// « À confirmer » : on regarde le prix de l'adresse retenue, pas celui des autres.
const vieux = [a("1", "Riz gras", 20000, undefined, true), a("2", "Riz gras", 30000), a("3", "Riz gras", 40000)];
assert.equal(prixDuMoment(vieux, lieu, null, null)[0].aConfirmer, true, "le moins cher n'a pas été reconfirmé");
assert.equal(prixDuMoment(vieux, lieu, (id) => (id === "2" ? 5000 : null), null)[0].aConfirmer, false, "l'adresse retenue (livrée) est reconfirmée");
// SF-UX-001 : « Les prix livrés à … » ne compare que les adresses qui livrent ce quartier.
const quatre = [...["1", "2", "3"].map((id) => a(id, "Riz gras", 20000 + 10000 * Number(id))), a("4", "Riz gras", 5000)];
const livrables = prixDuMoment(quatre, lieu, (id) => (id === "4" ? null : 2000), null, { livreesSeulement: true });
assert.deepEqual([livrables[0].adresses, livrables[0].miniGnf, livrables[0].maxiGnf], [3, 30000, 50000], "l'adresse qui ne livre pas est écartée du compte et de la fourchette");
assert.equal(prixDuMoment(quatre, lieu, (id) => (id === "1" || id === "2" ? 2000 : null), null, { livreesSeulement: true }).length, 0, "moins de 3 adresses livrables : pas de carte");
assert.equal(prixDuMoment(quatre, lieu, null, null)[0].adresses, 4, "sans quartier : tout le pays");
console.log("OK    prix du moment");
