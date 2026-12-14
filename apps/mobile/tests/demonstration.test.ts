import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validerPageRestaurants } from '../src/catalogue/client.ts';
import { titreEtatRestaurant } from '../src/catalogue/menu-groupes.ts';
import { LEGENDE_A_CONFIRMER, commandabilite, legendeAConfirmer, motifNonCommandable } from '../src/catalogue/parcours-client.ts';
import { texteBandeauDemonstration } from '../../../packages/shared/src/demonstration/bandeau.ts';

const fiche = { id: '00000000-0000-4000-8000-000000000001', nom: 'Fictif', lieu: 'Kaloum', categorie: '', ouvert: true, accepteCommandes: false, statutMisAJourLe: null, demonstration: true as const };

test('le marqueur de démonstration envoyé par le serveur est lu', () => {
  const page = validerPageRestaurants({ ok: true, restaurants: [fiche], suivant: null, luLe: new Date().toISOString() });
  assert.equal(page.restaurants[0].demonstration, true);
});

test('une démonstration le dit, au lieu de « commandes en pause »', () => {
  assert.equal(titreEtatRestaurant(fiche).texte, 'Démonstration');
  const d = commandabilite(fiche);
  assert.equal(d.commandable, false);
  assert.equal(d.titre, 'Démonstration');
  assert.equal(motifNonCommandable(fiche, new Date()), 'Démonstration : commande impossible');
});

test('un serveur ancien ou un vrai restaurant ne change rien', () => {
  assert.equal(titreEtatRestaurant({ ouvert: true, accepteCommandes: true }).texte, 'Ouvert');
});

test('bandeau : rien sans démonstration', () => {
  assert.equal(texteBandeauDemonstration(3, 0), null);
  assert.match(texteBandeauDemonstration(3, 3) ?? '', /fictifs/);
});

test('une fiche de démonstration ne dit jamais « vous pouvez le commander »', () => {
  const plats = [{ disponibilite: 'a_confirmer' as const }];
  assert.equal(legendeAConfirmer(fiche, plats), null);
  assert.equal(legendeAConfirmer({}, plats), LEGENDE_A_CONFIRMER);
  assert.equal(legendeAConfirmer({}, [{ disponibilite: 'disponible' as const }]), null);
});
