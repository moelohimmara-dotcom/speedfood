import assert from "node:assert/strict";
import { construireCsv } from "../../src/lib/system-admin/csv";
import { ENTETES_MODELE, ecartPourcent, ecartSignale, lireFichierReleve, LIGNES_FICHIER_MAX } from "../../src/lib/system-admin/releve-prix-fichier";

const R = "11111111-1111-4111-8111-111111111111";
const P = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const tete = "restaurant_id;restaurant;quartier;plat_id;plat;prix_actuel;prix_releve";

const ok = lireFichierReleve(`﻿${tete}\r\n"${R}";"Chez Awa";"Kipé";"${P(1)}";"Riz gras; sauce";25000;"30 000"\r\n${R};Chez Awa;Kipé;${P(2)};Poulet;40000;\r\n\r\n${R};Chez Awa;Kipé;${P(3).toUpperCase()};Thé;3000;3500\r\n`);
assert.ok("lignes" in ok);
if ("lignes" in ok) {
  assert.deepEqual(ok.lignes.map((l) => [l.ligne, l.platId, l.brut]), [[2, P(1), "30 000"], [5, P(3), "3500"]], "vide ignoré, identifiants en minuscules, « ; » dans un nom respecté, numéros de ligne du tableur");
  assert.equal(ok.lignes[0].restaurantId, R);
}

const virgule = lireFichierReleve(`restaurant_id,plat_id,prix_releve\n${R},${P(1)},1000\n`);
assert.ok("lignes" in virgule && virgule.lignes.length === 1, "séparateur virgule reconnu");

const double = lireFichierReleve(`${tete}\n${R};a;b;${P(1)};c;1;100\n${R};a;b;${P(1)};c;1;200\n`);
assert.ok("lignes" in double && double.lignes.length === 1 && double.doublons.join() === "3", "plat en double signalé, première ligne gardée");

for (const mauvais of [null, "", "   ", "a;b;c\n1;2;3", `restaurant_id;plat_id\n${R};${P(1)}`]) assert.ok("erreur" in lireFichierReleve(mauvais), `refusé : ${String(mauvais)}`);
assert.ok("erreur" in lireFichierReleve(`${tete}\n${"x\n".repeat(LIGNES_FICHIER_MAX + 1)}`), "fichier trop long");

assert.deepEqual([ecartPourcent(1000, 1500), ecartPourcent(1000, 400), ecartPourcent(0, 100)], [50, -60, null]);
assert.deepEqual([ecartSignale(1000, 1500), ecartSignale(1000, 1501), ecartSignale(1000, 400), ecartSignale(1000, 1000), ecartSignale(0, 5)], [false, true, true, false, true], "plus de 50 % signalé, 50 % pile non");
// Aller-retour : le tableau que nous produisons est relu tel quel après remplissage dans le tableur.
const modele = construireCsv(ENTETES_MODELE, [[R, "Chez \"Awa\"; Bar", "Kipé", P(1), "Riz; gras", 25000, ""], [R, "Chez Awa", "Kipé", P(2), "Thé", 3000, ""]]).replace('"25000";""', '"25000";"30000"');
const relu = lireFichierReleve(modele);
assert.ok("lignes" in relu && relu.lignes.length === 1 && relu.lignes[0].platId === P(1) && relu.lignes[0].brut === "30000" && relu.lignes[0].restaurantId === R, "aller-retour du tableau");
console.log("OK    fichier de relevé de prix");
