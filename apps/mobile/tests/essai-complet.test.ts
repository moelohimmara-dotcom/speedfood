import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { photosCuisines } from '../src/catalogue/accueil.ts';

/** Corrections de l'essai complet sur émulateur du 29/11/2026 (après la refonte du parcours client). */
const lire = (p: string) => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');

test('connexion refusée : l’e-mail reste, l’erreur est sous le bouton, pas de boutons de panne de session', () => {
  const compte = lire('connexion/CompteReel.tsx');
  assert.doesNotMatch(compte, /gestion\.connecter\(email,motDePasse\);setEmail\(''\)/, 'l’e-mail n’est plus effacé avant la réponse');
  assert.match(compte, /catch\(e\)\{setRefusIdentifiants\(true\);throw e;\}setEmail\(''\)/, 'effacé seulement après une connexion réussie');
  assert.match(compte, /\{erreur&&<Text accessibilityRole="alert" style=\{s\.erreurFormulaire\}>\{erreur\}<\/Text>\}/);
  assert.match(compte, /erreur&&!refusIdentifiants&&<Action titre="Relire la session protégée"/);
  assert.match(compte, /erreur&&!refusIdentifiants&&<Action titre="Effacer la session de cet appareil"/);
  assert.match(compte, /useEffect\(\(\)=>\{setErreur\(null\);setMessage\(''\);\},\[vue\]\);/, 'l’erreur ne suit pas d’un onglet à l’autre');
});

test('recherche : pas de « Aucun restaurant ne correspond » pendant la préparation de la recherche de plats', () => {
  assert.match(lire('catalogue/CatalogueReel.tsx'), /!\(recherche\.trim\(\)\.length >= 2 && rechercheArticles\.etat === 'chargement'\) && <Text/);
});

test('cuisines : une photo par rond (couverture du premier restaurant de la cuisine), sinon l’initiale', () => {
  const photos = photosCuisines([
    { categorie: 'Grillades', couvertureUrl: null }, { categorie: 'Grillades', couvertureUrl: 'https://x/g.jpg' },
    { categorie: 'Grillades', couvertureUrl: 'https://x/g2.jpg' }, { categorie: null, couvertureUrl: 'https://x/n.jpg' }, { categorie: 'Africain' },
  ]);
  assert.deepEqual([...photos.entries()], [['Grillades', 'https://x/g.jpg']]);
  assert.match(lire('catalogue/CatalogueReel.tsx'), /photosDesCuisines\.get\(cuisine\) \? <Image/);
});

test('fiche : le statut va dans la tuile d’état, « Nouveau » une seule fois, plats sans photo sans grosse initiale', () => {
  const fiche = lire('catalogue/FicheRestaurant.tsx');
  assert.match(fiche, /\{meta !== '' && <Text style=\{s\.meta\}>\{meta\}<\/Text>\}/);
  assert.match(fiche, /filter\(b => note \|\| b !== 'Nouveau'\)/);
  assert.match(fiche, /\{p\.photoUrl \? <VignettePlat url=\{p\.photoUrl\}/);
});

test('accueil : « X ajouté à votre panier » s’efface seul ; « Panier enregistré » n’est plus affiché à chaque ajout', () => {
  const cat = lire('catalogue/CatalogueReel.tsx');
  assert.match(cat, /setTimeout\(\(\) => setMessagePanier\(''\), 5000\)/);
  assert.match(cat, /panier\.statut !== 'Panier enregistré sur cet appareil' &&/);
});

test('visite guidée : rejoue la visite de bienvenue en quatre écrans', () => {
  assert.match(lire('accueil/AccueilPremierLancement.tsx'), /export function rejouerAccueil\(\): boolean/);
  const cat = lire('catalogue/CatalogueReel.tsx');
  assert.match(cat, /function ouvrirVisite\(\) \{ if \(!rejouerAccueil\(\)\) setVisiteOuverte\(true\); \}/);
  assert.match(cat, /accessibilityLabel="Visite guidée" onPress=\{ouvrirVisite\}/);
});
