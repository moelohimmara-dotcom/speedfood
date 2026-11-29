import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lieuLivraison, repartirAccueil } from '../src/catalogue/accueil.ts';

/** Refonte du parcours client, lot 1 (29/11/2026) : entrée directe sur les restaurants et nouvel accueil. */
const lire = (p: string) => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');

test('accueil : les restaurants ouverts d’abord, les fermés ensuite, l’ordre reçu gardé dans chaque groupe', () => {
  const liste = [{ id: 'a', ouvert: false }, { id: 'b', ouvert: true }, { id: 'c', ouvert: true }, { id: 'd', ouvert: false }];
  const { ouverts, fermes } = repartirAccueil(liste);
  assert.deepEqual(ouverts.map(r => r.id), ['b', 'c']);
  assert.deepEqual(fermes.map(r => r.id), ['a', 'd']);
  assert.deepEqual(repartirAccueil([]), { ouverts: [], fermes: [] });
});

test('accueil : « Commander à … » montre le quartier choisi, sinon toute la ville', () => {
  assert.equal(lieuLivraison({ id: 'Kipé', nom: 'Kipé', parDefaut: true }), 'Kipé');
  assert.equal(lieuLivraison(null), 'Tout Conakry');
});

test('accueil : en-tête du lieu, plus de grand titre ni de compteur technique, cartes refondues', () => {
  const cat = lire('catalogue/CatalogueReel.tsx');
  assert.match(cat, /<Text style=\{s\.lieuSurtitre\}>Commander à<\/Text>/);
  assert.match(cat, /\{selection && <Text accessibilityRole="header" style=\{s\.titre\}>/, 'le grand titre ne sert plus qu’à la fiche');
  assert.doesNotMatch(cat, /restaurant\{visibles\.length > 1 \? 's' : ''\} sur \{restaurants\.length\}/, 'plus de « 6 restaurants sur 61 »');
  assert.match(cat, /<CarteRestaurantAccueil key=\{'ouvert-' \+ r\.id\}/);
  assert.match(cat, /variante="compacte"/);
  assert.match(cat, /Vous payez après confirmation/);
  assert.match(cat, /s\.cuisineRond/, 'cuisines en ronds');
});

test('carte de restaurant : ni délai ni frais inventés (connus seulement à la commande)', () => {
  const carte = lire('catalogue/CarteRestaurantAccueil.tsx');
  assert.doesNotMatch(carte, /\bmin\b.*GNF|frais de livraison|\d+-\d+ min/);
  assert.match(carte, /CouvertureRestaurant url=\{r\.couvertureUrl\}/);
});

test('entrée : plus de « Qui êtes-vous ? », la visite mène droit aux restaurants', () => {
  const entree = lire('accueil/AccueilPremierLancement.tsx');
  assert.match(entree, /if \(e\.versChoix\) \{ terminer\(\); return; \}/);
  assert.match(entree, /<Bouton titre="Passer" variante="texte" onPress=\{terminer\} \/>/);
  assert.match(entree, /'Voir les restaurants'/);
});
