import { test } from "node:test";
import assert from "node:assert/strict";
import { lireCorpsAffectation, lireCorpsModificationTable, lireCorpsTable, lireReponsePlanSalle } from "@speedfood/shared/contracts/salle";
import { creerApp } from "../src/app.ts";
import { creerAccesSalle, creerServiceSalle, type PortsSalle } from "../src/reservation/salle.ts";
import type { Deps } from "../src/types.ts";
import { depsEssai } from "./deps-essai.ts";

/** Plan de salle (SF-PIVOT-003, lot 4) : contrat, service, accès et routes. Les règles de chevauchement sont jouées sur une base jetable par `test:salle`. */
const PORTEUR = "aaaaaaaa.bbbbbbbb.cccccccc";
const AUTH = { authorization: `Bearer ${PORTEUR}` };
const UID = "00000000-0000-4000-8000-00000000000a";
const RESTO = "11111111-1111-4111-8111-111111111111";
const T1 = "aaaaaaaa-0000-4000-8000-000000000001";
const RES = "bbbbbbbb-0000-4000-8000-000000000002";
const TABLE = { id: T1, numero: "12", places: 4, zone: "Terrasse", active: true };

test("contrat : une table (numéro au format des QR, places 1 à 50, zone) ; aucune clé en trop, jamais de restaurant", () => {
  const ok = lireCorpsTable({ numero: " 12 ", places: 4, zone: "  Terrasse " });
  assert.ok(ok.ok);
  assert.deepEqual(ok.valeurs, { numero: "12", places: 4, zone: "Terrasse" });
  assert.equal((lireCorpsTable({ numero: "A1", places: 2 }) as { valeurs: { zone: string } }).valeurs.zone, "Salle");
  assert.equal((lireCorpsTable({ numero: "B2", places: 2, zone: undefined }) as { valeurs: { zone: string } }).valeurs.zone, "Salle", "formulaire : zone laissée vide");
  const mauvais = [{ numero: "a;b", places: 2 }, { numero: "12345678901", places: 2 }, { numero: "", places: 2 }, { numero: "1", places: 0 }, { numero: "1", places: 51 }, { numero: "1", places: 2.5 }, { numero: "1", places: 2, zone: "x".repeat(41) }, { numero: "1", places: 2, restaurantId: RESTO }];
  for (const corps of mauvais) assert.equal(lireCorpsTable(corps).ok, false, JSON.stringify(corps));
});

test("contrat : modification (places, zone, active) sans changer le numéro ; au moins un champ", () => {
  assert.ok(lireCorpsModificationTable({ places: 6 }).ok);
  assert.ok(lireCorpsModificationTable({ active: false }).ok);
  for (const corps of [{}, { numero: "9" }, { places: 0 }, { active: "non" }]) assert.equal(lireCorpsModificationTable(corps).ok, false, JSON.stringify(corps));
});

test("contrat : affectation = 0 à 6 tables distinctes, identifiants valides", () => {
  assert.ok(lireCorpsAffectation({ tableIds: [] }).ok);
  assert.ok(lireCorpsAffectation({ tableIds: [T1] }).ok);
  for (const corps of [{ tableIds: [T1, T1] }, { tableIds: ["x"] }, { tableIds: Array.from({ length: 7 }, (_, i) => `aaaaaaaa-0000-4000-8000-00000000000${i}`) }, {}, { tableIds: [T1], reservationId: RES }]) {
    assert.equal(lireCorpsAffectation(corps).ok, false, JSON.stringify(corps));
  }
});

test("réponse : lue strictement", () => {
  const ok = lireReponsePlanSalle({ ok: true, jour: "2026-12-16", tables: [TABLE], affectations: [{ reservationId: RES, tableIds: [T1] }] });
  assert.equal(ok.tables[0].zone, "Terrasse");
  assert.throws(() => lireReponsePlanSalle({ ok: true, jour: "2026-12-16", tables: [{ ...TABLE, restaurantId: RESTO }], affectations: [] }));
});

function ports(vus: unknown[][], surcharge: Partial<PortsSalle> = {}): PortsSalle {
  return {
    lirePlan: async (restaurantId) => { vus.push(["plan", restaurantId]); return { tables: [TABLE], affectations: [] }; },
    creerTable: async (restaurantId, v) => { vus.push(["creer", restaurantId, v.numero]); return { etat: "creee" }; },
    modifierTable: async (restaurantId, id) => { vus.push(["modifier", restaurantId, id]); return { etat: "modifiee" }; },
    affecter: async (restaurantId, operateur, reservation, tables) => { vus.push(["affecter", restaurantId, operateur, reservation, tables]); return { etat: "affectee" }; },
    maintenant: () => new Date("2026-12-16T10:00:00Z"),
    ...surcharge,
  };
}
const ctx = { supabase: {}, restaurantId: RESTO } as never;

test("service : le restaurant vient du contexte, l'opérateur du jeton ; les refus de la base deviennent des messages", async () => {
  const vus: unknown[][] = [];
  const s = creerServiceSalle(ports(vus, { affecter: async () => ({ etat: "refus", code: "TABLE_OCCUPEE" }), creerTable: async () => ({ etat: "refus", code: "NUMERO_PRIS" }), modifierTable: async () => ({ etat: "refus", code: "TABLE_RESERVEE" }) }));
  const plan = await s.lire(ctx, null);
  assert.ok(plan.ok);
  assert.equal(plan.jour, "2026-12-16");
  const a = await s.affecter(ctx, UID, RES, [T1]);
  assert.ok(!a.ok);
  assert.equal(a.erreur.code, "CONFLIT_ETAT");
  assert.match(a.erreur.message, /déjà prise/);
  const c = await s.creerTable(ctx, { numero: "12", places: 4, zone: "Salle" });
  assert.ok(!c.ok);
  assert.match(c.erreur.message, /numéro/i);
  const m = await s.modifierTable(ctx, T1, { active: false });
  assert.ok(!m.ok);
  assert.match(m.erreur.message, /réservation/i);
  assert.deepEqual(vus[0], ["plan", RESTO]);
});

test("accès : l'affectation passe par la fonction SQL ; les tables sont lues avec le restaurant du contexte", async () => {
  const appels: unknown[] = [];
  const filtres: unknown[] = [];
  const chaine: Record<string, unknown> = {};
  for (const m of ["select", "eq", "gt", "lt", "order", "in", "limit"]) chaine[m] = (...a: unknown[]) => { filtres.push([m, ...a]); return chaine; };
  chaine.then = (ok: (v: unknown) => unknown) => ok({ data: [], error: null });
  const acces = creerAccesSalle({ admin: () => ({ rpc: async (n: string, a: unknown) => { appels.push([n, a]); return { data: { etat: "affectee" }, error: null }; }, from: () => chaine }) as never });
  await acces.affecter(RESTO, UID, RES, [T1]);
  assert.deepEqual(appels, [["fn_affecter_tables_reservation", { p_restaurant_id: RESTO, p_operateur: UID, p_reservation_id: RES, p_tables: [T1] }]]);
  await acces.lirePlan(RESTO, new Date("2026-12-16T00:00:00Z"), new Date("2026-12-17T00:00:00Z"));
  assert.ok(filtres.some((f) => (f as unknown[])[0] === "eq" && (f as unknown[])[1] === "restaurant_id" && (f as unknown[])[2] === RESTO));
});

test("routes : sans jeton 401, corps refusé avant le service, identifiants mal formés = introuvable", async () => {
  const vus: unknown[][] = [];
  const deps = depsEssai({
    verificateurs: { strict: async (j: string) => (j === PORTEUR ? { id: UID } : null), local: async () => null },
    restaurant: { contexte: async () => ({ supabase: {}, restaurantId: RESTO }) },
    salle: creerServiceSalle(ports(vus)),
  } as unknown as Partial<Deps>);
  const app = creerApp(deps);
  const envoyer = (methode: string, chemin: string, corps: unknown, entetes: Record<string, string> = AUTH) =>
    app.request(`/api/v1/restaurant/plan-salle${chemin}`, { method: methode, headers: { "content-type": "application/json", ...entetes }, body: corps === undefined ? undefined : JSON.stringify(corps) });
  assert.equal((await envoyer("GET", "", undefined, {})).status, 401);
  assert.equal((await envoyer("POST", "/tables", { numero: "1", places: 2 }, {})).status, 401);
  assert.equal((await envoyer("POST", "/tables", { numero: "1", places: 2, restaurantId: RESTO })).status, 400);
  assert.equal((await envoyer("PUT", "/tables/pas-un-id", { places: 3 })).status, 404);
  assert.equal((await envoyer("PUT", "/reservations/pas-un-id", { tableIds: [] })).status, 404);
  assert.deepEqual(vus, []);
  assert.equal((await envoyer("GET", "?jour=2026-12-16", undefined)).status, 200);
  assert.equal((await envoyer("POST", "/tables", { numero: "1", places: 2 })).status, 201);
  assert.equal((await envoyer("PUT", `/tables/${T1}`, { places: 3 })).status, 200);
  assert.equal((await envoyer("PUT", `/reservations/${RES}`, { tableIds: [T1] })).status, 200);
  assert.deepEqual(vus.map((v) => v[0]), ["plan", "creer", "modifier", "affecter"]);
  assert.deepEqual(vus[3], ["affecter", RESTO, UID, RES, [T1]]);
});
