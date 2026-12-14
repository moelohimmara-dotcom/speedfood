import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../../web/src/lib/db/database.types';
import { lireMenu, lireRestaurants } from '../src/catalogue/lectures.ts';
import { lireIndexArticles } from '../src/catalogue/index-articles.ts';

/** L'application ne reçoit, pour un restaurant de démonstration, ni avis, ni confirmation, ni commande ouverte. Un vrai restaurant ne change pas. */
const DEMO = '00000000-0000-4000-8000-000000000001';
const VRAI = '00000000-0000-4000-8000-000000000002';
const maintenant = new Date().toISOString();
const parametres = async () => ({ disponibiliteFraicheurHeures: 6, commandePropositionDelaiMinutes: 30, prixPlatMaxGnf: 5000000 });
function db(repondre: (u: URL) => unknown) {
  return createClient<Database>('https://base-essai.invalid', 'anon-essai', { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: async url => new Response(JSON.stringify(repondre(new URL(String(url)))), { headers: { 'content-type': 'application/json' } }) } });
}
const restaurant = (id: string, donnees_demo: boolean) => ({ id, nom: donnees_demo ? 'Fictif' : 'Vrai', donnees_demo, ouvert: true, accepte_commandes: true, statut_mis_a_jour_le: maintenant, avis_somme: 180, avis_total: 40, menu_categories: null, neighborhoods: null });
const plat = (id: string, restaurant_id: string) => ({ id, nom: 'Riz', description: null, prix: 30000, prix_promo: null, disponible: true, disponibilite_confirmee_le: maintenant, photo_url: null, restaurant_id });
const table = (u: URL) => u.pathname.split('/').pop()!;

function verifierDemo(r: { demonstration?: boolean; accepteCommandes: boolean; note?: number | null; avisTotal?: number; cote?: number | null; badges?: string[] }) {
  assert.equal(r.demonstration, true);
  assert.equal(r.accepteCommandes, false);
  assert.equal(r.note, null);
  assert.equal(r.avisTotal, 0);
  assert.equal(r.cote ?? null, null);
  assert.deepEqual(r.badges ?? [], []);
}
function verifierVrai(r: { demonstration?: boolean; accepteCommandes: boolean; note?: number | null; avisTotal?: number }) {
  assert.equal(r.demonstration, undefined);
  assert.equal(r.accepteCommandes, true);
  assert.equal(r.note, 4.5);
  assert.equal(r.avisTotal, 40);
}

test('liste des restaurants : la démonstration est signalée et vidée', async () => {
  const page = await lireRestaurants(null, db(u => {
    if (table(u) !== 'restaurants') return [];
    assert.ok(u.searchParams.get('select')?.includes('donnees_demo'), 'la colonne est demandée');
    return [restaurant(DEMO, true), restaurant(VRAI, false)];
  }));
  verifierDemo(page.restaurants[0]);
  verifierVrai(page.restaurants[1]);
});

test('menu : aucun plat de démonstration n’est « confirmé »', async () => {
  const menu = async (id: string, demo: boolean) => lireMenu(id, null, db(u => table(u) === 'restaurants' ? restaurant(id, demo) : table(u) === 'menu_items' ? [plat('p1', id)] : []), parametres);
  const fictif = (await menu(DEMO, true))!;
  verifierDemo(fictif.restaurant);
  assert.equal(fictif.plats[0].confirmeLe, null);
  assert.equal(fictif.plats[0].disponibilite, 'a_confirmer');
  const vrai = (await menu(VRAI, false))!;
  verifierVrai(vrai.restaurant);
  assert.equal(vrai.plats[0].disponibilite, 'disponible');
});

test('index de recherche : même règle', async () => {
  const index = await lireIndexArticles(db(u => table(u) === 'restaurants' ? [restaurant(DEMO, true), restaurant(VRAI, false)] : table(u) === 'menu_items' ? [plat('p1', DEMO), plat('p2', VRAI)] : []), parametres, false);
  verifierDemo(index.restaurants[0]);
  verifierVrai(index.restaurants[1]);
  assert.equal(index.articles[0].confirmeLe, undefined);
  assert.equal(index.articles[0].disponibilite, 'a_confirmer');
  assert.equal(index.articles[1].disponibilite, 'disponible');
});
