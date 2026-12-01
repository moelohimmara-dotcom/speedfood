import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creerFileMesures, envoyerMesures, lignesAffiche, lireStatsExploration, noterToucher, oublierStatsExploration } from '../src/catalogue/mesure-appli.ts';
import { famillesAvecPhotos } from '../src/catalogue/familles-accueil.ts';
import { hasard, SEUIL_ACTIVATION } from '../../../packages/shared/src/menu/apprentissage.ts';
import type { LigneMesure } from '../../../packages/shared/src/menu/apprentissage.ts';

/** Lot 3 de la recherche dans l'appli (01/12/2026) : mesure anonyme, exploration des familles et des découvertes. */
const lire = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

function fileEssai() {
  const envois: LigneMesure[][] = []; const minuteries: (() => void)[] = [];
  const file = creerFileMesures(async l => { envois.push(l); }, 4000, f => { minuteries.push(f); });
  return { file, envois, minuteries };
}

test('file : envoi groupé après le délai, une seule minuterie', () => {
  const { file, envois, minuteries } = fileEssai();
  file.noter(lignesAffiche('familles', ['riz-sauce', 'attieke']));
  noterToucher('familles', 'riz-sauce', file);
  assert.equal(envois.length, 0); assert.equal(minuteries.length, 1);
  minuteries[0]();
  assert.deepEqual(envois, [[{ rubrique: 'familles', bras: 'riz-sauce', evenement: 'affiche' }, { rubrique: 'familles', bras: 'attieke', evenement: 'affiche' }, { rubrique: 'familles', bras: 'riz-sauce', evenement: 'touche' }]]);
  assert.equal(file.enAttente(), 0);
});

test('file : envoi immédiat à 40 lignes, lots de 40 au plus, plafond mémoire', () => {
  const { file, envois } = fileEssai();
  file.noter(Array.from({ length: 95 }, () => ({ rubrique: 'recherche' as const, bras: 'voisin', evenement: 'affiche' as const })));
  assert.deepEqual(envois.map(l => l.length), [40, 40, 15]);
  const g = fileEssai();
  for (let i = 0; i < 10; i++) g.file.noter(lignesAffiche('recherche', Array(39).fill('voisin')));
  assert.ok(g.envois.every(l => l.length <= 40));
});

test('file : suggestions coupées = rien n’est gardé ni envoyé', () => {
  const { file, envois, minuteries } = fileEssai();
  file.noter(lignesAffiche('familles', ['a']));
  file.autoriser(false);
  file.noter(lignesAffiche('familles', ['b']));
  minuteries.forEach(f => f());
  assert.equal(envois.length, 0); assert.equal(file.enAttente(), 0);
});

test('bras invalides ignorés (jamais un texte libre envoyé)', () => {
  assert.deepEqual(lignesAffiche('familles', ['Riz sauce', '', 'riz-sauce']).map(l => l.bras), ['riz-sauce']);
  const { file } = fileEssai();
  noterToucher('recherche', undefined, file); noterToucher('recherche', 'Foutou banane', file);
  assert.equal(file.enAttente(), 0);
});

test('envoi : POST vers l’API, sans identité ni cookie ; une panne est avalée', async () => {
  let vu: { url: string; init: RequestInit } | null = null;
  await envoyerMesures([{ rubrique: 'familles', bras: 'a', evenement: 'affiche' }], (async (url: string, init: RequestInit) => { vu = { url, init }; return new Response(null, { status: 204 }); }) as unknown as typeof fetch);
  assert.ok(vu); const v = vu as { url: string; init: RequestInit };
  assert.equal(v.url, 'https://speedfood-api.moelohimmara.workers.dev/api/v1/mesures');
  assert.equal(v.init.method, 'POST'); assert.equal(v.init.credentials, 'omit');
  assert.deepEqual(Object.keys(v.init.headers as object), ['Content-Type']);
  await envoyerMesures([{ rubrique: 'familles', bras: 'a', evenement: 'affiche' }], (async () => { throw new Error('réseau'); }) as unknown as typeof fetch);
});

test('statistiques : lues, validées, gardées 10 minutes ; panne = vides', async () => {
  oublierStatsExploration();
  let appels = 0;
  const f = (async () => { appels++; return new Response(JSON.stringify({ ok: true, rubriques: { familles: { 'riz-sauce': { affiches: 320, touches: 40 }, 'MAL': { affiches: 1, touches: 1 } }, autre: { x: { affiches: 1, touches: 1 } } } }), { headers: { 'content-type': 'application/json' } }); }) as unknown as typeof fetch;
  const m = await lireStatsExploration(f, 1_000);
  assert.deepEqual([...(m.get('familles') ?? new Map()).entries()], [['riz-sauce', { affiches: 320, touches: 40 }]]);
  assert.equal(m.has('autre'), false);
  await lireStatsExploration(f, 1_000 + 60_000);
  assert.equal(appels, 1);
  oublierStatsExploration();
  assert.equal((await lireStatsExploration((async () => { throw new Error(); }) as unknown as typeof fetch)).size, 0);
  oublierStatsExploration();
});

test('familles : ordre du moment sans données ; exploration à l’intérieur du groupe du moment avec données', () => {
  const midi = new Date('2026-12-01T12:30:00Z');
  const sans = famillesAvecPhotos(null, midi).map(f => f.cle);
  assert.deepEqual(famillesAvecPhotos(null, midi, new Map([['burger', { affiches: 10, touches: 9 }]])).map(f => f.cle), sans);
  const derniere = sans[sans.length - 1];
  const stats = new Map([[derniere, { affiches: SEUIL_ACTIVATION, touches: SEUIL_ACTIVATION }]]);
  const avec = famillesAvecPhotos(null, midi, stats, hasard(4)).map(f => f.cle);
  assert.deepEqual([...avec].sort(), [...sans].sort());
  assert.notDeepEqual(avec, sans);
});

test('écrans : familles, Pour vous et résultats mesurés ; interrupteur respecté ; envoi en arrière-plan', () => {
  const pourVous = lire('../src/catalogue/PourVousAccueil.tsx');
  assert.match(pourVous, /useAffichageMesure\('familles'/);
  assert.match(pourVous, /noterToucher\('familles', f\.cle\)/);
  assert.match(pourVous, /coefficientBandit\(bras, stats/);
  assert.match(pourVous, /useAffichageMesure\('pour_vous_decouvertes'/);
  const resultats = lire('../src/catalogue/ResultatsOffres.tsx');
  assert.match(resultats, /<MesureAffichage rubrique="recherche"/);
  assert.match(resultats, /carte\(duo\.demande, 'demande'\)/);
  assert.match(lire('../src/catalogue/usePersonnalisation.ts'), /fileMesures\.autoriser\(habitudes\.suggestionsPersonnalisees !== false\)/);
  assert.match(lire('../src/catalogue/CatalogueReel.tsx'), /useViderMesuresEnArrierePlan\(\)/);
});
