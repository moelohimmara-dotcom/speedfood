import { test } from "node:test";
import assert from "node:assert/strict";
import { lireCorpsCreationAvecPlats, lireReponsePrecommandes, totalPrecommande } from "@speedfood/shared/contracts/precommande";
import { lireCorpsCreationReservation } from "@speedfood/shared/contracts/reservation";
import { creerApp } from "../src/app.ts";
import { creerAccesReservationClient } from "../src/reservation/acces.ts";
import { creerAccesPrecommandes } from "../src/reservation/precommande.ts";
import { traduireRefusCreation } from "../src/reservation/regles.ts";
import type { Deps } from "../src/types.ts";
import { depsEssai } from "./deps-essai.ts";

/** Précommande à la réservation (SF-PIVOT-003, lot 2) : contrat, routes et accès. La règle des plats elle-même est jouée sur une base jetable par `test:precommande`. */
const PORTEUR = "aaaaaaaa.bbbbbbbb.cccccccc";
const AUTH = { authorization: `Bearer ${PORTEUR}` };
const UID = "00000000-0000-4000-8000-00000000000a";
const RESTO = "11111111-1111-4111-8111-111111111111";
const ID = "aaaaaaaa-0000-4000-8000-000000000001";
const PLAT = "bbbbbbbb-0000-4000-8000-000000000002";
const OPTION = "cccccccc-0000-4000-8000-000000000003";
const BASE = { restaurantId: RESTO, creneau: "2026-11-12T19:00:00Z", nbPersonnes: 4, nom: "Aminata Camara", telephone: "620 00 00 01" };
const PLATS = [{ menuItemId: PLAT, quantite: 2, optionIds: [OPTION] }];
const RESERVATION = {
  id: ID, reference: "SF-R-AAAAA", restaurantId: RESTO, restaurantNom: "Chez Fatou", creneau: "2026-11-12T19:00:00.000Z", nbPersonnes: 4,
  nom: "Aminata Camara", telephone: "+224620000001", note: null, statut: "demandee", motif: null, creeLe: "2026-11-10T10:00:00.000Z",
};

test("contrat : les plats s'ajoutent à la demande ; l'ancienne demande refuse toujours toute clé inconnue", () => {
  const r = lireCorpsCreationAvecPlats({ ...BASE, plats: PLATS });
  assert.ok(r.ok);
  assert.deepEqual(r.valeurs.plats, PLATS);
  assert.equal(r.valeurs.telephone, "+224620000001");
  assert.equal(lireCorpsCreationReservation({ ...BASE, plats: PLATS }).ok, false);
});

test("contrat : plats absents, vides, trop nombreux ou mal formés refusés ; jamais de prix venu du navigateur", () => {
  const mauvais: unknown[] = [
    undefined, [], Array.from({ length: 21 }, () => PLATS[0]), [{ ...PLATS[0], quantite: 0 }], [{ ...PLATS[0], quantite: 21 }], [{ ...PLATS[0], quantite: 1.5 }],
    [{ ...PLATS[0], menuItemId: "x" }], [{ ...PLATS[0], optionIds: "x" }], [{ ...PLATS[0], optionIds: [OPTION, OPTION] }], [{ ...PLATS[0], prix: 1 }],
  ];
  for (const plats of mauvais) assert.equal(lireCorpsCreationAvecPlats({ ...BASE, plats }).ok, false, JSON.stringify(plats));
});

test("total : somme des lignes, remise seulement quand elle porte sur toute la carte", () => {
  const plats = [{ nom: "Poulet", prixUnitaireGnf: 45000, quantite: 2, options: [] }, { nom: "Jus", prixUnitaireGnf: 10000, quantite: 1, options: [] }];
  assert.deepEqual(totalPrecommande({ plats, remisePct: null }), { total: 100000, remise: 0, aPayer: 100000 });
  assert.deepEqual(totalPrecommande({ plats, remisePct: 15 }), { total: 100000, remise: 15000, aPayer: 85000 });
});

test("refus PLAT_INDISPONIBLE : message qui dit quoi faire", () => {
  const e = traduireRefusCreation("PLAT_INDISPONIBLE", 2);
  assert.equal(e.code, "CONFLIT_ETAT");
  assert.match(e.message, /plat/i);
});

function banc() {
  const vus: unknown[][] = [];
  const ok = { ok: true as const };
  const deps = depsEssai({
    verificateurs: { strict: async (j) => (j === PORTEUR ? { id: UID } : null), local: async () => null },
    limiterClientApplication: async (id) => { vus.push(["limite", id]); },
    restaurant: { ...depsEssai().restaurant, contexte: (async () => ({ supabase: {}, utilisateurId: UID, restaurantId: RESTO, role: "manager" })) as never },
    reservations: { ...depsEssai().reservations, creer: (async (id: string, d: unknown) => { vus.push(["creer", id, d]); return { ...ok, reservation: RESERVATION, idempotent: false }; }) as never },
    precommandes: {
      deClient: (async (id: string, ids: string[]) => { vus.push(["client", id, ids]); return { ...ok, precommandes: [] }; }) as never,
      deRestaurant: (async (ctx: { restaurantId: string }, ids: string[]) => { vus.push(["restaurant", ctx.restaurantId, ids]); return { ...ok, precommandes: [] }; }) as never,
    },
  });
  return { app: creerApp(deps), vus };
}
const POST = (corps: unknown, headers: Record<string, string> = AUTH) => ({ method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify(corps) });

test("route POST /reservations/avec-plats : compte du jeton, plafond, 201 ; corps invalide ou sans jeton : service jamais appelé", async () => {
  const b = banc();
  const r = await b.app.request("/api/v1/reservations/avec-plats", POST({ ...BASE, plats: PLATS }));
  assert.equal(r.status, 201);
  assert.deepEqual(b.vus.map((v) => v[0]), ["limite", "creer"]);
  assert.equal(b.vus[1][1], UID);
  assert.deepEqual((b.vus[1][2] as { plats: unknown }).plats, PLATS);
  assert.equal((await b.app.request("/api/v1/reservations/avec-plats", POST(BASE))).status, 400);
  assert.equal((await b.app.request("/api/v1/reservations/avec-plats", POST({ ...BASE, plats: PLATS }, {}))).status, 401);
  assert.equal(b.vus.filter((v) => v[0] === "creer").length, 1);
});

test("routes de lecture : compte du jeton côté client, restaurant de l'appartenance côté restaurateur ; identifiants contrôlés", async () => {
  const b = banc();
  const c = await b.app.request(`/api/v1/reservations/plats?ids=${ID}`, { headers: AUTH });
  assert.equal(c.status, 200);
  assert.deepEqual(await c.json(), { ok: true, precommandes: [] });
  assert.equal((await b.app.request(`/api/v1/restaurant/reservation-plats?ids=${ID}`, { headers: AUTH })).status, 200);
  assert.deepEqual(b.vus.filter((v) => v[0] !== "limite"), [["client", UID, [ID]], ["restaurant", RESTO, [ID]]]);
  assert.equal((await b.app.request("/api/v1/reservations/plats?ids=abc", { headers: AUTH })).status, 400);
  assert.equal((await b.app.request(`/api/v1/reservations/plats?ids=${ID}`)).status, 401);
});

test("accès : avec des plats, une seule fonction SQL reçoit la demande et ses plats ; sans plats, appel inchangé", async () => {
  const appels: [string, Record<string, unknown>][] = [];
  const base = { rpc: async (nom: string, args: Record<string, unknown>) => { appels.push([nom, args]); return { data: { etat: "refus", code: "PLAT_INDISPONIBLE" }, error: null }; } };
  const acces = creerAccesReservationClient({ client: () => base as never });
  const ligne = { restaurantId: RESTO, clientUserId: UID, nom: "Awa", telephone: "+224620000001", nbPersonnes: 2, creneau: "2026-11-12T19:00:00.000Z", note: null };
  assert.deepEqual(await acces.creerAtomique({ ...ligne, plats: PLATS }), { ok: false, genre: "refus", code: "PLAT_INDISPONIBLE" });
  await acces.creerAtomique(ligne);
  assert.deepEqual(appels.map((a) => a[0]), ["fn_creer_reservation_avec_plats", "fn_creer_reservation_atomique"]);
  assert.deepEqual(appels[0][1].p_plats, PLATS);
  assert.equal("p_plats" in appels[1][1], false);
});

test("accès en lecture : filtré sur le compte ou le restaurant, lignes regroupées, réponse lisible par le site", async () => {
  const filtres: unknown[] = [];
  const lignes = [
    { reservation_id: ID, nom: "Poulet", prix_unitaire_gnf: 47000, quantite: 2, options: [{ id: OPTION, nom: "Piment", prix: 2000 }], position: 1, reservations_table: { offre_pourcentage: 10, offres_creneau: { portee: "toute_carte" } } },
    { reservation_id: ID, nom: "Jus", prix_unitaire_gnf: 10000, quantite: 1, options: [], position: 2, reservations_table: { offre_pourcentage: 10, offres_creneau: { portee: "toute_carte" } } },
  ];
  const requete = {
    select: () => requete, order: () => requete,
    in: (col: string, v: unknown) => { filtres.push(["in", col, v]); return requete; },
    eq: (col: string, v: unknown) => { filtres.push(["eq", col, v]); return requete; },
    then: (fini: (r: unknown) => unknown) => Promise.resolve({ data: lignes, error: null }).then(fini),
  };
  const acces = creerAccesPrecommandes({ admin: () => ({ from: () => requete }) as never });
  const client = await acces.deClient(UID, [ID]);
  assert.deepEqual(client, [{ reservationId: ID, remisePct: 10, plats: [{ nom: "Poulet", prixUnitaireGnf: 47000, quantite: 2, options: ["Piment"] }, { nom: "Jus", prixUnitaireGnf: 10000, quantite: 1, options: [] }] }]);
  assert.deepEqual(lireReponsePrecommandes({ ok: true, precommandes: client }).precommandes, client);
  await acces.deRestaurant(RESTO, [ID]);
  assert.deepEqual(filtres, [
    ["in", "reservation_id", [ID]], ["eq", "reservations_table.client_user_id", UID],
    ["in", "reservation_id", [ID]], ["eq", "reservations_table.restaurant_id", RESTO],
  ]);
});

export type _Verif = Deps["precommandes"];
