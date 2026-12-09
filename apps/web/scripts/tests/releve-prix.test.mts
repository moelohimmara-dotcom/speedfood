import assert from "node:assert/strict";
import { lireReleve, RELEVE_MAX_PLATS } from "../../src/lib/system-admin/releve-prix-regles";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const lire = (champs: Array<[string, unknown]>) => lireReleve(champs, 500000);

const ok = lire([["restaurant_id", "x"], [`prix_${id(1)}`, "25000"], [`prix_${id(2)}`, " 25 000 "], [`prix_${id(3)}`, ""], [`prix_${id(4)}`, "  "]]);
assert.deepEqual(ok.lignes, [{ platId: id(1), prix: 25000 }, { platId: id(2), prix: 25000 }], "vide ignoré, espaces des milliers acceptés");
assert.equal(ok.erreurs.length, 0);

for (const mauvais of ["0", "-5", "12,5", "12.5", "abc", "1e3", "500001", "99999999999999"]) {
  const r = lire([[`prix_${id(1)}`, mauvais]]);
  assert.deepEqual([r.lignes.length, r.erreurs.length], [0, 1], `refusé : ${mauvais}`);
}
assert.equal(lire([["prix_pas-un-id", "100"]]).erreurs.length, 1, "identifiant de plat invalide");
assert.deepEqual(lire([[`prix_${id(1)}`, new Blob([])]]).lignes, [], "fichier ignoré");

const beaucoup = Array.from({ length: RELEVE_MAX_PLATS + 1 }, (_, i): [string, unknown] => [`prix_${id(i + 1)}`, "1000"]);
assert.equal(lire(beaucoup).tropDeLignes, true, "plafond par envoi");
assert.equal(lire(beaucoup.slice(0, RELEVE_MAX_PLATS)).lignes.length, RELEVE_MAX_PLATS);
console.log("OK    relevé de prix");
