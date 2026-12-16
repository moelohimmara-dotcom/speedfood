import assert from "node:assert/strict";
import { ajusterChoix, lienReserver, lireChoixMenu, nombrePortions, CHOIX_MENU_LIGNES_MAX, CHOIX_MENU_QUANTITE_MAX } from "../../src/lib/reservation/choix-menu";
import { estCheminInterneSur } from "../../src/lib/auth/redirection";

const R = "11111111-1111-4111-8111-111111111111";
const id = (n: number) => `bbbbbbbb-0000-4000-8000-${String(n).padStart(12, "0")}`;
const carte = Array.from({ length: 30 }, (_, i) => ({ id: id(i + 1), nom: `Plat ${i + 1}`, prix: 10000, options: [] }));

// Ajouter, retirer, supprimer à zéro, sans toucher l'objet reçu.
const vide = {};
const un = ajusterChoix(vide, id(1), 1);
assert.deepEqual(un, { [id(1)]: 1 });
assert.deepEqual(vide, {}, "l'objet reçu n'est pas modifié");
assert.deepEqual(ajusterChoix(un, id(1), 1), { [id(1)]: 2 });
assert.deepEqual(ajusterChoix(un, id(1), -1), {}, "zéro portion : le plat sort de la liste");
assert.deepEqual(ajusterChoix({}, id(1), -1), {});

// Bornes : portions par plat et nombre de plats différents.
let c: Record<string, number> = {};
for (let i = 0; i < CHOIX_MENU_QUANTITE_MAX + 5; i++) c = ajusterChoix(c, id(1), 1);
assert.equal(c[id(1)], CHOIX_MENU_QUANTITE_MAX);
for (let i = 2; i <= 25; i++) c = ajusterChoix(c, id(i), 1);
assert.equal(Object.keys(c).length, CHOIX_MENU_LIGNES_MAX);
assert.equal(nombrePortions(c), CHOIX_MENU_QUANTITE_MAX + CHOIX_MENU_LIGNES_MAX - 1);

// Lien vers le formulaire : sans choix, l'adresse ne change pas.
assert.equal(lienReserver(R, {}), `/restaurants/${R}/reserver`);
assert.equal(lienReserver(R, { [id(1)]: 2 }), `/restaurants/${R}/reserver?plats=${id(1)}.2`);
// Le choix le plus gros possible doit survivre à la connexion (retour refusé au-delà de 500 caractères).
assert.ok(estCheminInterneSur(lienReserver(R, c)), `retour accepté (${lienReserver(R, c).length} caractères)`);

// Lecture côté serveur : aller-retour, et tout ce qui est douteux est écarté.
const relu = lireChoixMenu(`${id(1)}.2,${id(2)}.1`, carte);
assert.deepEqual(relu, [{ menuItemId: id(1), quantite: 2, optionIds: [] }, { menuItemId: id(2), quantite: 1, optionIds: [] }]);
assert.deepEqual(lireChoixMenu(undefined, carte), []);
assert.deepEqual(lireChoixMenu("", carte), []);
assert.deepEqual(lireChoixMenu(["a", "b"], carte), [], "paramètre répété : ignoré");
assert.deepEqual(lireChoixMenu(`${id(99)}.1,n'importe quoi,${id(1)}.0,${id(2)}.-3,${id(3)}.1.5,${id(4)}.abc`, carte), [], "plat inconnu ou quantité illisible : écarté");
assert.deepEqual(lireChoixMenu(`${id(1)}.999`, carte), [{ menuItemId: id(1), quantite: CHOIX_MENU_QUANTITE_MAX, optionIds: [] }]);
assert.deepEqual(lireChoixMenu(`${id(1)}.1,${id(1)}.4`, carte).length, 1, "doublon : une seule ligne");
assert.equal(lireChoixMenu(carte.map((p) => `${p.id}.1`).join(","), carte).length, CHOIX_MENU_LIGNES_MAX);
console.log("choix depuis le menu : ok");
