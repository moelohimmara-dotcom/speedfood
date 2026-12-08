import assert from "node:assert/strict";
import { cartesPourZone, ouvrentBientot, prixDeLAccueil } from "../../src/lib/site/prix-accueil";

const maintenant = new Date("2026-12-08T01:00:00Z");
const resto = (id: string, quartierId: string) => ({ id, quartierId, communeId: "c", prefectureId: "p", regionId: "r" });
const plat = (nom: string, prix: number, prixConfirmeLe = "2026-12-07T10:00:00Z") => ({ nom, prix, prixPromo: null, disponible: true, photoUrl: `https://x/demo/photos/${encodeURIComponent(nom)}.jpg`, prixConfirmeLe });
const restaurants = [resto("1", "kipe"), resto("2", "kipe"), resto("3", "bonfi")];
const plats = new Map([
  ["1", [plat("Poulet braisé alloco", 50000), plat("Soda orange", 6000), plat("Riz gras", 30000, "2026-11-01T00:00:00Z")]],
  ["2", [plat("poulet braisé alloco", 45000), plat("Soda orange", 6000), plat("Riz gras", 35000)]],
  ["3", [plat("Poulet braisé alloco", 60000), plat("Soda orange", 5000), plat("Riz gras", 40000), plat("Demi-poulet braisé", 20000)]],
]);
const prix = prixDeLAccueil(restaurants, plats, maintenant, 7);
const tout = cartesPourZone(prix, null).cartes;
assert.deepEqual(tout.map((c) => c.nom).sort(), ["Poulet braisé alloco", "Riz gras"], "ni boisson, ni plat à moins de 3 adresses");
assert.equal(tout.find((c) => c.nom === "Poulet braisé alloco")?.mini, 45000);
assert.equal(tout.find((c) => c.nom === "Riz gras")?.aConfirmer, true, "le prix le plus bas date de plus de 7 jours");
const zone = { niveau: "quartier" as const, id: "kipe", slug: "kipe", nom: "Kipé" };
assert.equal(cartesPourZone(prix, zone).local, false, "pas assez de plats comparables dans le quartier : tout le pays");

const r = (nom: string, horaires: string, ouvert = false) => ({ nom, horaires, ouvert, accepteCommandes: ouvert });
const bientot = ouvrentBientot([r("midi", "Tous les jours, 12h-22h"), r("matin", "Tous les jours, 10h-22h"), r("ouvert", "Tous les jours, 10h-22h", true), r("flou", "le soir")], maintenant);
assert.deepEqual(bientot.map((b) => [b.restaurant.nom, b.libelle]), [["matin", "Ouvre à 10h"], ["midi", "Ouvre à 12h"]]);
console.log("OK    prix de l'accueil et ouvertures");
