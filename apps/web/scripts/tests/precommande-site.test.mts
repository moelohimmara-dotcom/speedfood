import assert from "node:assert/strict";
import { lireSelection, platsPrecommandables, totalSelection } from "../../src/lib/reservation/precommande-carte";
import { cheminCreation, cheminPrecommandes, corpsCreation } from "../../src/lib/reservation/api-regles";

const R = "11111111-1111-4111-8111-111111111111";
const P1 = "bbbbbbbb-0000-4000-8000-000000000001";
const P2 = "bbbbbbbb-0000-4000-8000-000000000002";
const O1 = "cccccccc-0000-4000-8000-000000000001";
const maintenant = new Date("2026-12-14T12:00:00Z");
const plat = (id: string, o: Record<string, unknown> = {}) => ({ id, nom: "Poulet " + id.slice(-1), prix: 50000, prix_promo: null, disponible: true, prix_confirme_le: "2026-12-12T00:00:00Z", ...o });

// Seuls les plats disponibles au prix confirmé récemment sont proposés ; le prix promo l'emporte.
const carte = platsPrecommandables(
  [plat(P1, { prix_promo: 45000 }), plat(P2, { disponible: false }), plat("x", { prix_confirme_le: "2026-12-01T00:00:00Z" }), plat("y", { prix_confirme_le: null })],
  [{ id: O1, menu_item_id: P1, nom: "Piment", prix: 2000 }],
  maintenant, 7,
);
assert.deepEqual(carte, [{ id: P1, nom: "Poulet 1", prix: 45000, options: [{ id: O1, nom: "Piment", prix: 2000 }] }]);

const selection = [{ menuItemId: P1, quantite: 2, optionIds: [O1] }];
assert.equal(totalSelection(carte, selection), 94000);
assert.deepEqual(lireSelection(""), [], "aucun plat : réservation de table seule");
assert.deepEqual(lireSelection(JSON.stringify(selection)), selection);
assert.equal(lireSelection("{"), null);
assert.equal(lireSelection(JSON.stringify([{ menuItemId: P1, quantite: 0, optionIds: [] }])), null);

const demande = { restaurantId: R, creneau: "2026-12-20T19:00:00.000Z", nbPersonnes: 2, nom: "Awa", telephone: "+224620000001", note: null };
assert.equal("plats" in corpsCreation(demande), false, "sans plats : corps inchangé");
assert.equal(cheminCreation(demande), "/api/v1/reservations");
assert.deepEqual(corpsCreation({ ...demande, plats: selection }), { ...demande, plats: selection });
assert.equal(cheminCreation({ ...demande, plats: selection }), "/api/v1/reservations/avec-plats");
assert.equal(cheminPrecommandes([R], "client"), `/api/v1/reservations/plats?ids=${R}`);
assert.equal(cheminPrecommandes([R], "restaurant"), `/api/v1/restaurant/reservation-plats?ids=${R}`);
assert.equal(cheminPrecommandes([], "client"), null);
assert.equal(cheminPrecommandes(["x"], "client"), null);

console.log("precommande-site.test.mts : tous les tests passent.");
