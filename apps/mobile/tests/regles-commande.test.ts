import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUDGET_PLANCHER_GNF, livraisonVersZoneAutorisee, manqueMinimumCommande, messageMinimumCommande, minimumCommandeSaisiValide, saisieRechercheSure, verifierBudget, RECHERCHE_LONGUEUR_MAX } from '../../../packages/shared/src/commande/regles-commande.ts';
import { creerCacheCatalogue, TAILLE_MAX_ENTREE } from '../src/catalogue/cache-catalogue.ts';

/** Règles et garde-fous du 29/11/2026 : budget, minimum de commande, zones de livraison, codes promo, recherche, mémoire. */
const racine = new URL('../../', import.meta.url);
const lire = (p: string) => readFileSync(new URL(p, racine), 'utf8');

test('budget : plancher à 15 000 GNF, livraison incluse jusqu’à 30 000 GNF', () => {
  assert.equal(BUDGET_PLANCHER_GNF, 15000);
  const bas = verifierBudget(10000); assert.equal(bas.ok, false); if (!bas.ok) assert.match(bas.message, /Budget trop bas pour un repas/);
  assert.deepEqual(verifierBudget(30000), { ok: true, livraisonIncluse: true });
  assert.deepEqual(verifierBudget(50000), { ok: true, livraisonIncluse: false });
  assert.equal(verifierBudget(Number.NaN).ok, false);
});

test('minimum de commande : montant manquant, message, saisie du restaurateur bornée', () => {
  assert.equal(manqueMinimumCommande(40000, 0), null);
  assert.equal(manqueMinimumCommande(40000, null), null);
  assert.equal(manqueMinimumCommande(40000, 50000), 10000);
  assert.equal(manqueMinimumCommande(50000, 50000), null);
  assert.equal(messageMinimumCommande(50000, 10000).replace(/\s/g, ' '), 'Minimum de commande dans ce restaurant : 50 000 GNF. Ajoutez encore 10 000 GNF.');
  assert.equal(minimumCommandeSaisiValide('25 000'), 25000);
  assert.equal(minimumCommandeSaisiValide('-5'), null);
  assert.equal(minimumCommandeSaisiValide('3000000'), null);
  assert.equal(minimumCommandeSaisiValide('12.5'), null);
});

test('livraison : seulement vers une zone déclarée ; sans zone, non ; sans quartier connu, la distance décide', () => {
  const zones = [{ communeId: 'ratoma', quartierId: null }, { communeId: null, quartierId: 'q-kaloum-1' }];
  assert.equal(livraisonVersZoneAutorisee(zones, { quartierId: 'kipe', communeId: 'ratoma' }), true);
  assert.equal(livraisonVersZoneAutorisee(zones, { quartierId: 'q-kaloum-1', communeId: 'kaloum' }), true);
  assert.equal(livraisonVersZoneAutorisee(zones, { quartierId: 'q-matam', communeId: 'matam' }), false);
  assert.equal(livraisonVersZoneAutorisee([], { quartierId: 'kipe', communeId: 'ratoma' }), false);
  assert.equal(livraisonVersZoneAutorisee(zones, { quartierId: null, communeId: null }), null);
});

test('serveur : zone non desservie refusée à l’estimation et à l’envoi, code promo une fois par compte, minimum revérifié', () => {
  const lecture = lire('web/src/lib/livraison/lecture.ts');
  assert.match(lecture, /code: "zone_non_desservie", message: MESSAGE_ZONE_NON_DESSERVIE\(zone\.nomQuartier\)/);
  assert.match(lecture, /if \(destination\?\.quartierId && depart\.mode === "propre"\) \{/, 'zones : seulement pour un restaurant qui livre lui-même ; livreurs Speedfood = distance');
  assert.match(lecture, /if \(\(zones\.data \?\? \[\]\)\.length === 0\) return \{ autorisee: null, nomQuartier: null \};/, 'sans zone déclarée pendant le pilote : la distance décide');
  const creation = lire('web/src/lib/commande/creation.ts');
  assert.match(creation, /\.filter\("code_promo", "eq", campagnePromo\.code\)\.not\("statut", "in", "\(refusee,annulee\)"\)/);
  assert.match(creation, /const manque = manqueMinimumCommande\(sousTotalStocke, minimum\);/);
  const migration = lire('../supabase/migrations/20261129130000_minimum_commande.sql');
  assert.match(migration, /check \(minimum_commande_gnf >= 0 and minimum_commande_gnf <= 2000000\)/);
  assert.match(migration, /grant select \(minimum_commande_gnf\) on public\.restaurants to anon, authenticated;/);
});

test('recherche : saisie bornée à 100 caractères, sans couper un caractère composé', () => {
  assert.equal(saisieRechercheSure('a'.repeat(250)).length, RECHERCHE_LONGUEUR_MAX);
  assert.equal(Array.from(saisieRechercheSure('é'.repeat(150))).length, RECHERCHE_LONGUEUR_MAX);
});

test('mémoire du téléphone : une entrée trop grosse n’est jamais gardée ; le stockage natif purge et plafonne', async () => {
  const ecrites: string[] = [];
  const cache = creerCacheCatalogue({ lire: async () => null, ecrire: async (c) => { ecrites.push(c); } });
  await cache.lire('petit', async () => ({ a: 1 }), v => v);
  await cache.lire('gros', async () => ({ a: 'x'.repeat(TAILLE_MAX_ENTREE) }), v => v);
  assert.deepEqual(ecrites, ['petit']);
  const natif = readFileSync(new URL('../src/catalogue/cache-catalogue-natif.ts', import.meta.url), 'utf8');
  assert.match(natif, /DELETE FROM cache_catalogue WHERE ecrit_le < \?/);
  assert.match(natif, /ORDER BY ecrit_le DESC LIMIT \?/);
  assert.match(natif, /s\.purger\?\.\(Date\.now\(\) - VALIDITE_CACHE_MS, ENTREES_MAX\)/);
});
