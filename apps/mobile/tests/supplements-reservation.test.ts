import test from 'node:test';
import assert from 'node:assert/strict';
import { OPTIONS_PAR_PLAT_MAX } from '../../../packages/shared/src/contracts/precommande.ts';
import {
  basculerSupplement, libelleSupplements, platsDemandes, platsReservables, prixPortionGnf, totalChoixGnf, type PlatReservable,
} from '../src/connexion/choix-plats-reservation.ts';

const P1 = '33333333-3333-4333-8333-333333333331';
const P2 = '33333333-3333-4333-8333-333333333332';
const O1 = '77777777-7777-4777-8777-777777777771';
const O2 = '77777777-7777-4777-8777-777777777772';
const O3 = '77777777-7777-4777-8777-777777777773';

const carte: PlatReservable[] = [
  { id: P1, nom: 'Attiéké', prixGnf: 11000, options: [{ id: O1, nom: 'Piment', prixGnf: 0 }, { id: O2, nom: 'Poisson en plus', prixGnf: 3000 }, { id: O3, nom: 'Alloco', prixGnf: 2000 }] },
  { id: P2, nom: 'Beignets', prixGnf: 10500 },
];

test('plats proposables : les suppléments du menu suivent, ids valides seulement, dans l’ordre du menu', () => {
  const lus = platsReservables([
    { id: P1, nom: 'Attiéké', description: '', prixGnf: 11000, disponibilite: 'disponible', confirmeLe: null, options: [{ id: O1, nom: 'Piment', prixGnf: 0 }, { id: 'pas-un-uuid', nom: 'Faux', prixGnf: 1 }] },
    { id: P2, nom: 'Beignets', description: '', prixGnf: 10500, disponibilite: 'disponible', confirmeLe: null },
  ]);
  assert.deepEqual(lus[0].options, [{ id: O1, nom: 'Piment', prixGnf: 0 }]);
  assert.deepEqual(lus[1].options ?? [], []);
});

test('basculer : coche puis décoche, ne modifie jamais l’objet reçu, retire l’entrée vide', () => {
  const origine = {};
  const a = basculerSupplement(origine, carte[0], O2);
  assert.deepEqual(a, { [P1]: [O2] });
  assert.deepEqual(origine, {});
  assert.deepEqual(basculerSupplement(a, carte[0], O2), {}, 'décoché : l’entrée disparaît');
});

test('basculer : un supplément qui n’existe pas pour ce plat est refusé ; 10 au plus', () => {
  assert.deepEqual(basculerSupplement({}, carte[0], '88888888-8888-4888-8888-888888888888'), {});
  assert.deepEqual(basculerSupplement({}, carte[1], O1), {}, 'plat sans supplément');
  const ids = Array.from({ length: OPTIONS_PAR_PLAT_MAX + 1 }, (_, i) => '99999999-9999-4999-8999-' + String(i).padStart(12, '0'));
  const gros: PlatReservable = { id: P1, nom: 'Grand', prixGnf: 1, options: ids.map((id, i) => ({ id, nom: 'S' + i, prixGnf: 0 })) };
  let s = {};
  for (const id of ids) s = basculerSupplement(s, gros, id);
  assert.equal((s as Record<string, string[]>)[P1].length, OPTIONS_PAR_PLAT_MAX);
});

test('corps des plats : les suppléments cochés partent en optionIds, dans l’ordre du menu, pour les seuls plats choisis', () => {
  const corps = platsDemandes({ [P1]: 2, [P2]: 1 }, carte, { [P1]: [O3, O1], [P2]: [O1] });
  assert.deepEqual(corps, [{ menuItemId: P1, quantite: 2, optionIds: [O1, O3] }, { menuItemId: P2, quantite: 1, optionIds: [] }]);
  assert.deepEqual(platsDemandes({ [P2]: 1 }, carte, { [P1]: [O1] }), [{ menuItemId: P2, quantite: 1, optionIds: [] }], 'supplément d’un plat non choisi : ignoré');
  assert.equal(JSON.stringify(corps).includes('prix'), false, 'jamais un prix');
});

test('sans suppléments : le corps est identique à celui d’avant (optionIds vide)', () => {
  assert.deepEqual(platsDemandes({ [P1]: 1 }, carte), [{ menuItemId: P1, quantite: 1, optionIds: [] }]);
});

test('prix d’une portion et total : suppléments inclus, francs guinéens entiers', () => {
  assert.equal(prixPortionGnf(carte[0], [O1, O2]), 11000 + 0 + 3000);
  assert.equal(prixPortionGnf(carte[0], []), 11000);
  assert.equal(totalChoixGnf({ [P1]: 2, [P2]: 1 }, carte, { [P1]: [O2] }), 2 * 14000 + 10500);
  assert.equal(totalChoixGnf({ [P1]: 2 }, carte), 22000, 'sans argument de suppléments : comme avant');
});

test('libellé du récapitulatif : noms des suppléments cochés, dans l’ordre du menu', () => {
  assert.equal(libelleSupplements(carte[0], [O3, O1]), 'Piment, Alloco');
  assert.equal(libelleSupplements(carte[0], []), '');
});
