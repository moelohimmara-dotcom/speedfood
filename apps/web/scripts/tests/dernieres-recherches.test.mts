import assert from "node:assert/strict";
import { ajouterRecherche, lireRecherches, RECHERCHES_MAX } from "../../src/lib/site/dernieres-recherches";

assert.deepEqual(ajouterRecherche([], "  poulet yassa "), ["poulet yassa"], "espaces retirés");
assert.deepEqual(ajouterRecherche(["riz gras", "attiéké"], "Riz gras"), ["Riz gras", "attiéké"], "doublon (casse ignorée) : remonté en tête, jamais répété");
assert.deepEqual(ajouterRecherche(["riz"], "   "), ["riz"], "recherche vide ignorée");
const pleine = ajouterRecherche(["a", "b", "c", "d", "e", "f"], "g");
assert.equal(pleine.length, RECHERCHES_MAX);
assert.deepEqual([pleine[0], pleine.includes("a"), pleine.includes("f")], ["g", true, false], "la plus ancienne (dernière de la liste) sort");
assert.equal(ajouterRecherche([], "x".repeat(300))[0].length, 100, "longueur bornée");
assert.deepEqual([lireRecherches(null), lireRecherches(""), lireRecherches("{"), lireRecherches('{"a":1}'), lireRecherches('[1,"riz"," "]')], [[], [], [], [], ["riz"]], "valeur illisible : liste vide");
console.log("OK    dernières recherches");
