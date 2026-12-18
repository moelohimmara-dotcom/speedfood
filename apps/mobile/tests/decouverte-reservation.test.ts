import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FILTRES, filtrerRestaurants, filtresVisibles } from '../src/catalogue/accueil.ts';
import { libelleOffreAccroche, offresAMontrer } from '../src/connexion/offres-reservation.ts';
import type { RestaurantPublic } from '../../../packages/shared/src/contracts/catalogue.ts';
import type { OffreDuJour } from '../../../packages/shared/src/contracts/offres-creneau.ts';

let n = 0;
const r = (extra: Partial<RestaurantPublic> = {}): RestaurantPublic => ({ id: 'r' + ++n, nom: 'Resto ' + n, lieu: 'Kipé', categorie: 'Grillades', ouvert: true, accepteCommandes: false, statutMisAJourLe: null, ...extra });
const offre = (surcharge: Partial<OffreDuJour> = {}): OffreDuJour => ({ id: '55555555-5555-4555-8555-555555555551', type: 'remise_pourcentage', libelle: '-20 % sur toute la carte', heureDebutMin: 900, heureFinMin: 1020, personnesMin: 1, placesRestantes: 6, ...surcharge });
const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf8');

// ---------- aide au choix : des filtres qui parlent de réservation ----------

test('filtres de l’accueil : avec la commande en ligne, ceux d’avant ; sans, plus de « On peut commander »', () => {
  assert.deepEqual(filtresVisibles(true), FILTRES);
  assert.deepEqual(filtresVisibles().map(f => f.libelle), FILTRES.map(f => f.libelle), 'par défaut : comme avant');
  const libelles = filtresVisibles(false).map(f => f.libelle);
  assert.deepEqual(libelles, ['Tous', 'Ouverts', 'Promos', 'Très appréciés']);
  assert.equal(libelles.some(l => /command/i.test(l)), false);
});

test('filtre Promos : les restaurants dont un plat au moins est en promotion', () => {
  const a = r({ aDesPromos: true }); const b = r(); const c = r({ aDesPromos: false });
  assert.deepEqual(filtrerRestaurants([a, b, c], '', 'promos'), [a]);
});

test('filtre Très appréciés : seulement le badge réel « très apprécié », jamais un chiffre inventé', () => {
  const a = r({ badges: ['tres_apprecie'] }); const b = r({ badges: ['valeur_sure'] }); const c = r(); const d = r({ badges: ['nouveau', 'tres_apprecie'] });
  assert.deepEqual(filtrerRestaurants([a, b, c, d], '', 'apprecies'), [a, d]);
});

test('les filtres se combinent avec la recherche et la cuisine', () => {
  const a = r({ aDesPromos: true, categorie: 'Pizzas', nom: 'Roma' }); const b = r({ aDesPromos: true, categorie: 'Grillades', nom: 'Braise' });
  assert.deepEqual(filtrerRestaurants([a, b], 'roma', 'promos'), [a]);
  assert.deepEqual(filtrerRestaurants([a, b], '', 'promos', 'Grillades'), [b]);
});

test('les filtres d’avant ne changent pas', () => {
  const a = r({ accepteCommandes: true }); const b = r(); const c = r({ ouvert: false });
  assert.deepEqual(filtrerRestaurants([a, b, c], '', 'ouverts'), [a, b]);
  assert.deepEqual(filtrerRestaurants([a, b, c], '', 'commandables'), [a]);
});

// ---------- offres du jour mises en avant ----------

test('offres à mettre en avant : celles qui ont encore de la place, deux au plus, dans l’ordre reçu', () => {
  const o1 = offre({ id: '55555555-5555-4555-8555-555555555551' }); const o2 = offre({ id: '55555555-5555-4555-8555-555555555552', placesRestantes: 0 });
  const o3 = offre({ id: '55555555-5555-4555-8555-555555555553' }); const o4 = offre({ id: '55555555-5555-4555-8555-555555555554' });
  assert.deepEqual(offresAMontrer([o1, o2, o3, o4]).map(o => o.id), [o1.id, o3.id]);
  assert.deepEqual(offresAMontrer([o2]), [], 'complète : rien à montrer');
  assert.deepEqual(offresAMontrer([]), []);
});

test('accroche d’une offre : libellé du serveur, plage et places restantes, rien d’inventé', () => {
  assert.equal(libelleOffreAccroche(offre()), '-20 % sur toute la carte · de 15:00 à 17:00 · 6 places restantes');
  assert.equal(libelleOffreAccroche(offre({ libelle: 'Offert : café', placesRestantes: 1 })), 'Offert : café · de 15:00 à 17:00 · 1 place restante');
});

// ---------- preuve sociale réelle sur la carte ----------

test('carte de l’accueil : les badges réels de confiance sont montrés (deux au plus), via la fonction commune', () => {
  const carte = lire('../src/catalogue/CarteRestaurantAccueil.tsx');
  assert.match(carte, /badgesAffichables\(r\.badges\)/);
});

test('bloc de réservation : l’accroche des offres du jour est lue sans jeton et affichée avant le formulaire', () => {
  const bloc = lire('../src/connexion/ReserverTableReel.tsx');
  assert.match(bloc, /offresAMontrer\(/);
  assert.match(bloc, /libelleOffreAccroche\(/);
});

test('l’accueil propose les filtres de réservation quand la commande en ligne est coupée', () => {
  const catalogue = lire('../src/catalogue/CatalogueReel.tsx');
  assert.match(catalogue, /filtresVisibles\(COMMANDE_EN_LIGNE_DANS_APPLI\)\.map\(/);
});
