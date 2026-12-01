import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validerHabitudes } from '../src/connexion/preferences-client.ts';
import { famillesAvecPhotos } from '../src/catalogue/familles-accueil.ts';
import { construireProfil } from '../../../packages/shared/src/menu/profil-gouts.ts';
import { preparerCatalogueOffres } from '../../../packages/shared/src/menu/offres-recherche.ts';

/** Lots 1 et 2 de la recherche dans l'appli (01/12/2026) : habitudes datées, profil de goûts, écran des résultats, accueil, interrupteur. */
const lire = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('habitudes : commandes datées lues et bornées, lignes illisibles ignorées, interrupteur lu', () => {
  const h = validerHabitudes({
    restaurants: { R1: 2 }, plats: {}, cuisines: {}, commandes: 2, suggestionsPersonnalisees: true,
    commandesRecentes: [
      { creeLe: '2026-11-30T12:00:00Z', restaurantId: 'R1', lignes: [{ menuItemId: 'm1', nom: 'Foutou sauce graine', quantite: 2 }, { nom: 42 }] },
      { creeLe: 'pas une date', restaurantId: 'R1', lignes: [] },
    ],
  });
  assert.equal(h.commandesRecentes?.length, 1);
  assert.deepEqual(h.commandesRecentes?.[0].lignes, [{ menuItemId: 'm1', nom: 'Foutou sauce graine', quantite: 2 }]);
  assert.equal(h.suggestionsPersonnalisees, true);
  // Ancienne API (sans les nouveaux champs) : rien ne casse, suggestions activées par défaut.
  const ancienne = validerHabitudes({ restaurants: {}, plats: {}, cuisines: {}, commandes: 0 });
  assert.deepEqual(ancienne.commandesRecentes, []);
  assert.equal(ancienne.suggestionsPersonnalisees, true);
  assert.equal(validerHabitudes({ restaurants: {}, plats: {}, cuisines: {}, commandes: 0, suggestionsPersonnalisees: false }).suggestionsPersonnalisees, false);
});

test('profil de goûts : construit sur le téléphone depuis les commandes datées ; coupé si le client le refuse', () => {
  const src = lire('../src/catalogue/usePersonnalisation.ts');
  assert.match(src, /habitudes\.suggestionsPersonnalisees !== false \? construireProfil\(habitudes\.commandesRecentes \?\? \[\], new Date\(\)\) : null/);
  const p = construireProfil([{ creeLe: new Date().toISOString(), restaurantId: 'R1', lignes: [{ menuItemId: 'm1', nom: 'Foutou sauce graine', quantite: 1 }] }], new Date());
  assert.equal(p.commandes, 1);
});

test('résultats : côte à côte, message plat absent, étiquettes Plat voisin / Déjà commandé, profil transmis', () => {
  const src = lire('../src/catalogue/ResultatsOffres.tsx');
  assert.ok(src.includes('teteCoteACote(toutes, Boolean(repere || position))'));
  assert.ok(src.includes('Ce que vous cherchez') && src.includes('Plat voisin, près de vous'));
  assert.ok(src.includes('messagePlatAbsent(toutes, saisie)'));
  assert.ok(src.includes("'Plat voisin'") && src.includes("'Déjà commandé'"));
  assert.ok(src.includes('profil: gouts'));
  assert.ok(src.includes('Plats proches de votre recherche'));
});

test('accueil : familles en images dans l’ordre du moment, photos de vrais plats seulement', () => {
  const catalogue = preparerCatalogueOffres(
    [{ id: 'a', restaurantId: 'R', nom: 'Bouillie de mil', prixGnf: 8000, disponibilite: 'disponible', photo: 'https://x/b.jpg' }, { id: 'b', restaurantId: 'R', nom: 'Riz sauce arachide', prixGnf: 25000, disponibilite: 'epuise', photo: 'https://x/r.jpg' }],
    [{ id: 'R', nom: 'R', lieu: 'Kipé', ouvert: true, accepteCommandes: true }],
  );
  const matin = famillesAvecPhotos(catalogue, new Date('2026-12-01T07:00:00Z'));
  assert.ok(matin.slice(0, 2).some(f => f.cle === 'bouillie'));
  assert.equal(matin.find(f => f.cle === 'bouillie')?.photo, 'https://x/b.jpg');
  assert.equal(matin.find(f => f.cle === 'riz-sauce')?.photo, null, 'un plat épuisé ne prête pas sa photo');
  assert.equal(famillesAvecPhotos(null, new Date('2026-12-01T13:00:00Z'))[0].cle, 'riz-sauce');
  const accueil = lire('../src/catalogue/CatalogueReel.tsx');
  assert.ok(accueil.includes('<FamillesAccueil') && accueil.includes('<PourVousAccueil'));
  assert.ok(accueil.includes('budget !== null || personnalisation.contexte.gouts !== null'), 'index lu sans mot tapé seulement pour un vrai besoin');
});

test('interrupteur « Suggestions personnalisées » : dans les préférences, enregistré pour le compte', () => {
  const src = lire('../src/connexion/PreferencesReel.tsx');
  assert.ok(src.includes('titre="Suggestions personnalisées"'));
  assert.ok(src.includes('gestion.enregistrerProfil({ suggestionsPersonnalisees: v })'));
  assert.ok(lire('../src/connexion/client.ts').includes('corps.suggestionsPersonnalisees = champs.suggestionsPersonnalisees'));
});
