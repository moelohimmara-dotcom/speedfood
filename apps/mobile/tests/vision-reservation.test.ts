import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COMMANDE_EN_LIGNE_DANS_APPLI } from '../src/catalogue/mode-reservation.ts';
import { commandabilite } from '../src/catalogue/parcours-client.ts';
import { titreEtatRestaurant } from '../src/catalogue/menu-groupes.ts';

// SF-PIVOT-003 : l'application suit le site, on réserve une table et on choisit ses plats à l'avance ; la commande en ligne n'est plus proposée.
const ouvert = { ouvert: true, accepteCommandes: true, horaires: '11h-23h', demonstration: undefined } as const;

test('l’application n’offre plus la commande en ligne (masquée, rien n’est supprimé)', () => {
  assert.equal(COMMANDE_EN_LIGNE_DANS_APPLI, false);
});
test('restaurant ouvert, commande en ligne coupée : le menu se lit, le message parle de réservation', () => {
  const d = commandabilite(ouvert, false);
  assert.equal(d.commandable, false);
  assert.equal(d.raison, 'reservation');
  assert.match(d.message, /réserv/i);
  assert.doesNotMatch(d.message + d.titre, /pause|panier|livr/i);
});
test('la démonstration garde son message, même commande coupée', () => {
  assert.equal(commandabilite({ ...ouvert, demonstration: true }, false).raison, 'demonstration');
});
test('restaurant fermé : on le dit, sans parler de commande', () => {
  const d = commandabilite({ ...ouvert, ouvert: false }, false);
  assert.equal(d.raison, 'ferme');
  assert.doesNotMatch(d.message, /command/i);
});
test('par défaut les règles de la commande en ligne restent celles d’avant (ancienne appli, tests inchangés)', () => {
  assert.equal(commandabilite(ouvert).commandable, true);
  assert.equal(commandabilite({ ...ouvert, accepteCommandes: false }).raison, 'pause');
});
test('l’état affiché ne dit plus « Commandes en pause »', () => {
  assert.equal(titreEtatRestaurant({ ouvert: true, accepteCommandes: false, demonstration: undefined }, false).texte, 'Ouvert');
  assert.equal(titreEtatRestaurant({ ouvert: false, accepteCommandes: true, demonstration: undefined }, false).texte, 'Fermé');
  assert.equal(titreEtatRestaurant({ ouvert: true, accepteCommandes: false, demonstration: undefined }).texte, 'Commandes en pause');
});
