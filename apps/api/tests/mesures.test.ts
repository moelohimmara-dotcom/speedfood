import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ErreurMetier } from '@speedfood/shared/contracts/erreurs';
import type { LigneMesure } from '@speedfood/shared/menu/apprentissage';
import { creerApp } from '../src/app.ts';
import { depsEssai } from './deps-essai.ts';

const envoyer = (app: ReturnType<typeof creerApp>, corps: string) => app.request('/api/v1/mesures', { method: 'POST', body: corps, headers: { 'Content-Type': 'application/json' } });
const bon = JSON.stringify([{ rubrique: 'familles', bras: 'riz-sauce', evenement: 'affiche' }, { rubrique: 'recherche', bras: 'voisin', evenement: 'touche' }]);

test('mesures : un lot valide est noté, réponse vide 204, sans cache ni CORS', async () => {
  const notees: LigneMesure[][] = [];
  const app = creerApp(depsEssai({ mesures: { limiter: async () => {}, noter: async l => { notees.push([...l]); }, stats: async () => new Map() } }));
  const r = await envoyer(app, bon);
  assert.equal(r.status, 204);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal(r.headers.get('access-control-allow-origin'), null);
  assert.deepEqual(notees, [[{ rubrique: 'familles', bras: 'riz-sauce', evenement: 'affiche' }, { rubrique: 'recherche', bras: 'voisin', evenement: 'touche' }]]);
});

test('mesures : lots invalides refusés avant toute écriture', async () => {
  let appels = 0;
  const app = creerApp(depsEssai({ mesures: { limiter: async () => {}, noter: async () => { appels++; }, stats: async () => new Map() } }));
  const trop = JSON.stringify(Array.from({ length: 41 }, () => ({ rubrique: 'familles', bras: 'a', evenement: 'affiche' })));
  for (const corps of ['pas du json', '[]', '{}', trop, JSON.stringify([{ rubrique: 'inconnue', bras: 'a', evenement: 'affiche' }]), JSON.stringify([{ rubrique: 'familles', bras: 'Majuscule', evenement: 'affiche' }]), JSON.stringify([{ rubrique: 'familles', bras: 'a', evenement: 'commande' }]), JSON.stringify([{ rubrique: 'familles', bras: 'a', evenement: 'affiche', utilisateur: 'x' }]).replace('"utilisateur":"x"', '"u":"' + 'x'.repeat(5000) + '"')]) {
    const r = await envoyer(app, corps);
    assert.ok(r.status === 400 || r.status === 413, `refus attendu, obtenu ${r.status}`);
  }
  assert.equal(appels, 0);
});

test('mesures : débit dépassé = 429, rien n\'est noté', async () => {
  let appels = 0;
  const app = creerApp(depsEssai({ mesures: { limiter: async () => { throw new ErreurMetier('TROP_DE_REQUETES', 'Trop de requêtes.'); }, noter: async () => { appels++; }, stats: async () => new Map() } }));
  assert.equal((await envoyer(app, bon)).status, 429);
  assert.equal(appels, 0);
});

test('mesures : statistiques des rubriques explorées seulement, cache court', async () => {
  const demandees: string[] = [];
  const app = creerApp(depsEssai({ mesures: { limiter: async () => {}, noter: async () => {}, stats: async r => { demandees.push(r); return new Map([['riz-sauce', { affiches: 320, touches: 41 }]]); } } }));
  const r = await app.request('/api/v1/mesures/stats');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'public, max-age=600');
  assert.deepEqual(demandees.sort(), ['familles', 'pour_vous_decouvertes']);
  assert.deepEqual(await r.json(), { ok: true, rubriques: { familles: { 'riz-sauce': { affiches: 320, touches: 41 } }, pour_vous_decouvertes: { 'riz-sauce': { affiches: 320, touches: 41 } } } });
});
