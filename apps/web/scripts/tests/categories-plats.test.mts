import assert from "node:assert/strict";
import { CATEGORIES_PLATS, categorieDePlats, categoriesNonVides, estCleCategoriePlats, listeDeCategorie } from "../../src/lib/site/categories-plats";

assert.equal(CATEGORIES_PLATS.length, 9, "9 catégories de plats");
assert.equal(categorieDePlats("Riz & sauces"), "cuisine-guineenne");
assert.equal(categorieDePlats("Maghrébin"), "cuisines-afrique");
assert.equal(categorieDePlats("Italien et pizzas"), "fast-food");
assert.equal(categorieDePlats("Inconnue"), null, "catégorie non rangée : aucune");
const sources = CATEGORIES_PLATS.flatMap((c) => c.sources);
assert.equal(new Set(sources).size, sources.length, "une catégorie de cuisine n'est rangée qu'une fois");
assert.equal(sources.length, 16, "les 16 catégories de cuisine actuelles sont rangées");
console.log("OK    correspondance des catégories de cuisine vers les catégories de plats");

const visibles = categoriesNonVides([{ categorie: "Grillades" }, { categorie: "Riz & sauces" }, { categorie: "Grillades" }, { categorie: "Inconnue" }]);
assert.deepEqual(visibles.map((c) => [c.cle, c.nombre]), [["cuisine-guineenne", 1], ["grillades", 2]], "ordre de référence, vides masquées");
console.log("OK    catégories sans établissement masquées, ordre de référence gardé");

const r = (nom: string, categorie: string, ouvert: boolean) => ({ nom, categorie, ouvert, accepteCommandes: true });
const catalogue = [r("A", "Grillades", false), r("B", "Fast-food", true), r("C", "Grillades", true), r("D", "Grillades", true)];
const toutes = listeDeCategorie(catalogue, "grillades", false);
assert.deepEqual([toutes.liste.map((x) => x.nom), toutes.ouverts, toutes.total], [["C", "D", "A"], 2, 3], "ouverts d'abord, ordre gardé");
assert.deepEqual(listeDeCategorie(catalogue, "grillades", true).liste.map((x) => x.nom), ["C", "D"], "filtre « Ouvert maintenant »");
assert.equal(listeDeCategorie([{ ...r("E", "Grillades", true), accepteCommandes: false }], "grillades", false).ouverts, 0, "ouvert sans commandes : compté fermé");
assert.equal(estCleCategoriePlats("grillades"), true);
assert.equal(estCleCategoriePlats("inconnue"), false);
console.log("OK    liste d'une catégorie de plats : ouverts d'abord, filtre et compteurs");
