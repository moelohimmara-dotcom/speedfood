import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DIAPOS_ACCUEIL, LIEN_ESPACE_PRO, PROFILS_ACCUEIL } from '../src/accueil/parcours-accueil.ts';
import { CHOIX_ESPACES } from '../src/connexion/espace-visiteur.ts';
import { DIAPOS_CLIENT } from '../src/connexion/visite.ts';
import { QUESTIONS_AIDE, QUESTIONS_AIDE_RESTAURATEUR } from '../src/connexion/aide.ts';
import { espacesDisponibles, rubriques } from '../src/connexion/parametres-espaces.ts';
import { enteteAccueil } from '../src/catalogue/accueil-vivant.ts';

/** SF-PIVOT-003 : plus aucune trace de commande en ligne, de panier ni de livraison dans ce que la personne lit. */
const ANCIEN = /command|panier|livr/i;
const lire = (p: string) => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');
const propre = (nom: string, v: unknown) => assert.doesNotMatch(JSON.stringify(v, (cle, x) => (['cle', 'scene', 'genre'].includes(cle) ? undefined : x)), ANCIEN, nom);

test('textes : visite, choix d’espace, aide et paramètres parlent de réservation', () => {
  propre('visite du premier lancement', [DIAPOS_ACCUEIL, PROFILS_ACCUEIL, LIEN_ESPACE_PRO]);
  propre('choix d’espace', CHOIX_ESPACES);
  propre('visite guidée', DIAPOS_CLIENT);
  propre('aide', [QUESTIONS_AIDE, QUESTIONS_AIDE_RESTAURATEUR]);
  propre('paramètres', (['client', 'restaurant', 'equipe'] as const).map(rubriques));
  assert.match(JSON.stringify(DIAPOS_ACCUEIL), /Réservez/);
});

test('le livreur n’est plus proposé (la livraison n’existe plus)', () => {
  assert.deepEqual(CHOIX_ESPACES.map(c => c.espace), ['client', 'restaurateur']);
  assert.deepEqual(PROFILS_ACCUEIL.map(p => p.profil), ['client', 'restaurateur']);
  assert.deepEqual(espacesDisponibles({ connectee: true, restaurant: null, livreur: true, equipe: null }).map(e => e.id), ['client']);
});

test('accueil : l’en-tête compte les restaurants ouverts, sans parler de commandes', () => {
  const e = enteteAccueil({ maintenant: new Date('2026-12-18T19:00:00Z'), restaurants: [{ ouvert: true, accepteCommandes: false }, { ouvert: false, accepteCommandes: true }], listeComplete: true });
  assert.equal(e.ligne, '1 restaurant ouvert.');
});

test('écrans : ce qui reste de l’ancienne vision n’est plus affiché', () => {
  const garde = 'COMMANDE_EN_LIGNE_DANS_APPLI';
  const catalogue = lire('catalogue/CatalogueReel.tsx');
  assert.doesNotMatch(catalogue, /Commander à<\/Text>|Vous payez après confirmation|commander demande le réseau/);
  assert.match(catalogue, new RegExp(garde + ' && memos\\.length > 0'), 'plus de « Commander à nouveau »');
  const compte = lire('connexion/CompteReel.tsx');
  assert.match(compte, new RegExp(garde + '&&livreur&&'), 'pas d’espace livreur');
  assert.match(compte, new RegExp(garde + '&&<Text style=\\{s\\.secondaire\\}>Vous pouvez commander'));
  assert.match(lire('connexion/RestaurateurReel.tsx'), new RegExp(garde), 'espace restaurateur : réservations, pas de commandes');
  assert.match(lire('connexion/ServiceMenuReel.tsx'), new RegExp(garde + ' && <View style=\\{s\\.ligneInterrupteur\\}>'), 'plus d’interrupteur « Prend des commandes »');
  assert.match(lire('connexion/EquipeReel.tsx'), /modulesVisibles/, 'équipe : plus de commandes ni de livreurs');
  assert.match(lire('connexion/EspaceClientReel.tsx'), new RegExp(garde), 'plus de mode de commande ni d’adresses de livraison');
  assert.match(lire('catalogue/ResultatsOffres.tsx'), new RegExp(garde), 'recherche : plus de filtres de livraison');
});
