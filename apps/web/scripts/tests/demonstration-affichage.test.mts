// Ce que le public voit d'un restaurant de démonstration : jamais d'avis, de disponibilité confirmée ni de commande présentés comme réels.
import assert from "node:assert/strict";
import { notesPubliques, confirmationPublique, texteBandeauDemonstration, accepteCommandesPublic } from "../../src/lib/demonstration/affichage";

// Avis : aucun pour la démonstration, inchangés pour un vrai restaurant.
assert.deepEqual(notesPubliques(true, 153, 34), { somme: 0, total: 0 });
assert.deepEqual(notesPubliques(false, 153, 34), { somme: 153, total: 34 });

// Confirmations (disponibilité ou prix) : effacées pour la démonstration.
assert.equal(confirmationPublique(true, "2026-12-13T10:00:00Z"), null);
assert.equal(confirmationPublique(false, "2026-12-13T10:00:00Z"), "2026-12-13T10:00:00Z");

// Bandeau : rien sans démonstration ; le texte distingue « tout est fictif » de « certaines fiches ».
assert.equal(texteBandeauDemonstration(12, 0), null);
assert.equal(texteBandeauDemonstration(0, 0), null);
assert.match(texteBandeauDemonstration(60, 60) ?? "", /les restaurants, les menus et les prix sont fictifs\. Aucune commande n'est possible/);
assert.match(texteBandeauDemonstration(61, 60) ?? "", /Certaines fiches sont des démonstrations/);

// Commandes : une démonstration n'en prend jamais, même si la base la dit ouverte aux commandes.
assert.equal(accepteCommandesPublic(true, true), false);
assert.equal(accepteCommandesPublic(false, true), true);
assert.equal(accepteCommandesPublic(false, false), false);

// Commande en ligne coupée : personne n'est « en pause », « Ouvert maintenant » ne dépend plus que des horaires.
assert.equal(accepteCommandesPublic(true, true, false), true);
assert.equal(accepteCommandesPublic(false, false, false), true);

assert.match(texteBandeauDemonstration(61, 60, false) ?? "", /la réservation y est simulée/);
assert.match(texteBandeauDemonstration(60, 60, false) ?? "", /aucune table n'est réellement réservée/);

console.log("demonstration-affichage : OK");
