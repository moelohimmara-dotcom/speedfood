import assert from "node:assert/strict";
import { construireOffre, etatOffre, heuresDansOffre, heuresPossiblesOffre, libelleJours, remisesPossibles, resumeOffre, resumeOffreDuJour } from "../../src/lib/reservation/offres-console";
import { corpsCreation } from "../../src/lib/reservation/api-regles";

const champs = (o: Record<string, string>) => (nom: string) => o[nom] ?? "";
const base = { type: "remise_pourcentage", pourcentage: "20", portee: "hors_boissons", heureDebutMin: "900", heureFinMin: "1020", couvertsParJour: "10", personnesMin: "", debutLe: "2026-12-12", finLe: "2027-01-10" };

const r = construireOffre(champs(base), ["5", "1"]);
assert.ok(r.ok && r.corps.pourcentage === 20 && r.corps.articleOffert === null && r.corps.personnesMin === 1 && r.corps.jours.join() === "1,5", "remise lue, jours triés, minimum 1 par défaut");
const a = construireOffre(champs({ ...base, type: "article_offert", articleOffert: " Une  boisson ", pourcentage: "20" }), ["6"]);
assert.ok(a.ok && a.corps.pourcentage === null && a.corps.portee === null && a.corps.articleOffert === "Une boisson", "article offert : la remise saisie est ignorée");
assert.equal(construireOffre(champs(base), []).ok, false, "au moins un jour");
assert.equal(construireOffre(champs({ ...base, couvertsParJour: "abc" }), ["1"]).ok, false, "places non numériques refusées");
assert.equal(construireOffre(champs({ ...base, heureFinMin: "900" }), ["1"]).ok, false, "fin après début");

assert.deepEqual(remisesPossibles(10, 50), [10, 15, 20, 25, 30, 35, 40, 45, 50]);
assert.deepEqual(remisesPossibles(12, 20), [15, 20]);
const heures = heuresPossiblesOffre();
assert.deepEqual([heures[0].libelle, heures.at(-1)?.libelle, heures.length], ["10:00", "23:00", 53]);
assert.equal(libelleJours([1, 2, 3, 4, 5, 6, 7]), "Tous les jours");
assert.equal(libelleJours([1, 5]), "Lun, Ven");

const offre = { id: "dddddddd-0000-4000-8000-000000000001", libelle: "-20 %", arretee: false, type: "remise_pourcentage" as const, pourcentage: 20, portee: "hors_boissons" as const, articleOffert: null, jours: [1, 5], heureDebutMin: 900, heureFinMin: 1020, couvertsParJour: 1, personnesMin: 1, debutLe: "2026-12-12", finLe: "2027-01-10" };
assert.equal(resumeOffre(offre), "Lun, Ven · 15:00 à 17:00 · du 12 déc. au 10 janv. · 1 place par jour");
assert.deepEqual(["2026-12-11", "2026-12-12", "2027-01-11"].map((j) => etatOffre(offre, j)), ["a_venir", "active", "terminee"]);
assert.equal(etatOffre({ ...offre, arretee: true }, "2026-12-12"), "arretee");
assert.deepEqual(heuresDansOffre(["14:45", "15:00", "16:45", "17:00"], offre), ["15:00", "16:45"], "fin exclue");
assert.equal(resumeOffreDuJour({ id: offre.id, type: "remise_pourcentage", libelle: "-20 %", heureDebutMin: 900, heureFinMin: 1020, personnesMin: 1, placesRestantes: 0 }), "de 15:00 à 17:00 · complète");

const demande = { restaurantId: offre.id, creneau: "2026-12-12T15:00:00.000Z", nbPersonnes: 2, nom: "Aminata", telephone: "+224620000001", note: null };
assert.equal(Object.hasOwn(corpsCreation(demande), "offreId"), false, "sans offre : corps identique à celui d'avant");
assert.equal(corpsCreation({ ...demande, offreId: offre.id }).offreId, offre.id);
console.log("OK    offres sur créneau (console et formulaire)");
