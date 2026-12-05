import assert from "node:assert/strict";
import { CATEGORIES_PLATS, categorieDePlats, categoriesNonVides } from "../../src/lib/site/categories-plats";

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
