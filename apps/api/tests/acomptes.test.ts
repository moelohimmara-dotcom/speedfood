import { test } from "node:test";
import assert from "node:assert/strict";
import { lireReponseAcompteClient, lireReponseAcomptes, lireReponsePaiementAcompte } from "@speedfood/shared/contracts/acomptes";
import { creerApp } from "../src/app.ts";
import { creerAccesAcomptes, creerServiceAcomptes, type PortsAcomptes } from "../src/reservation/acomptes.ts";
import { creerAccesAcompteClient, creerServiceAcompteClient, type PortsAcompteClient } from "../src/reservation/acompte-client.ts";
import type { Deps } from "../src/types.ts";
import { depsEssai } from "./deps-essai.ts";

/** Acomptes de réservation (SF-PIVOT-003, lot 7), côté restaurateur : contrat, service, accès et route. Les règles de calcul sont jouées sur base jetable par `test:acompte`. */
const PORTEUR = "aaaaaaaa.bbbbbbbb.cccccccc";
const AUTH = { authorization: `Bearer ${PORTEUR}` };
const UID = "00000000-0000-4000-8000-00000000000a";
const RESTO = "11111111-1111-4111-8111-111111111111";

const ACOMPTE = { reference: "SF-R-ABCDE", creneau: "2026-12-20T19:00:00+00:00", nbPersonnes: 4, statut: "confirmee", etat: "attendu" as const, montantGnf: 30000, echeanceLe: "2026-12-20T15:00:00+00:00", payeLe: null };
const LISTE = { actif: true, acomptes: [ACOMPTE] };
const BRUT = {
  etat: "ok", actif: true,
  acomptes: [{ reference: "SF-R-ABCDE", creneau: "2026-12-20T19:00:00+00:00", nb_personnes: 4, statut: "confirmee", etat: "attendu", montant_gnf: 30000, echeance_le: "2026-12-20T15:00:00+00:00", paye_le: null }],
};

test("réponse : lue strictement, aucune clé inconnue, aucune coordonnée", () => {
  assert.deepEqual(lireReponseAcomptes({ ok: true, ...LISTE }), LISTE);
  assert.deepEqual(lireReponseAcomptes({ ok: true, actif: false, acomptes: [] }), { actif: false, acomptes: [] });
  for (const mauvais of [
    { ...LISTE, extra: 1 },
    { ...LISTE, actif: "oui" },
    { ...LISTE, acomptes: [{ ...ACOMPTE, telephone: "+224620000001" }] },
    { ...LISTE, acomptes: [{ ...ACOMPTE, etat: "inconnu" }] },
    { ...LISTE, acomptes: [{ ...ACOMPTE, montantGnf: 30000.5 }] },
    { ...LISTE, acomptes: [{ ...ACOMPTE, montantGnf: -1 }] },
  ]) assert.throws(() => lireReponseAcomptes({ ok: true, ...mauvais }));
});

const ctx = { supabase: {}, restaurantId: RESTO } as never;
function ports(vus: unknown[][], surcharge: Partial<PortsAcomptes> = {}): PortsAcomptes {
  return { lire: async (restaurantId, operateur) => { vus.push(["lire", restaurantId, operateur]); return { etat: "ok", liste: LISTE }; }, ...surcharge };
}

test("service : restaurant du contexte, opérateur du jeton ; refus de la base traduit", async () => {
  const vus: unknown[][] = [];
  const lu = await creerServiceAcomptes(ports(vus)).lire(ctx, UID);
  assert.ok(lu.ok);
  assert.deepEqual(vus[0], ["lire", RESTO, UID]);
  const r = await creerServiceAcomptes(ports([], { lire: async () => ({ etat: "refus", code: "NON_MEMBRE" }) })).lire(ctx, UID);
  assert.ok(!r.ok);
  assert.equal(r.erreur.code, "NON_AUTORISE");
});

test("accès : appelle la fonction SQL et passe les noms en camelCase", async () => {
  const appels: unknown[] = [];
  const acces = creerAccesAcomptes({ admin: () => ({ rpc: async (n: string, a: unknown) => { appels.push([n, a]); return { data: BRUT, error: null }; } }) as never });
  const r = await acces.lire(RESTO, UID);
  assert.deepEqual(appels, [["fn_acomptes_restaurant", { p_restaurant_id: RESTO, p_operateur: UID }]]);
  assert.ok(r.etat === "ok");
  assert.deepEqual(r.etat === "ok" ? r.liste : null, LISTE);
  const panne = creerAccesAcomptes({ admin: () => ({ rpc: async () => ({ data: null, error: { message: "x" } }) }) as never });
  await assert.rejects(() => panne.lire(RESTO, UID));
});

test("route : sans jeton 401, avec jeton la liste du restaurant du compte, aucun restaurant dans l'adresse", async () => {
  const vus: unknown[][] = [];
  const deps = depsEssai({
    verificateurs: { strict: async (j: string) => (j === PORTEUR ? { id: UID } : null), local: async () => null },
    restaurant: { contexte: async () => ({ supabase: {}, restaurantId: RESTO }) },
    acomptes: creerServiceAcomptes(ports(vus)),
  } as unknown as Partial<Deps>);
  const app = creerApp(deps);
  assert.equal((await app.request("/api/v1/restaurant/acomptes")).status, 401);
  const ok = await app.request("/api/v1/restaurant/acomptes", { headers: AUTH });
  assert.equal(ok.status, 200);
  const corps = (await ok.json()) as { ok: boolean; acomptes: { montantGnf: number }[] };
  assert.equal(corps.acomptes[0]?.montantGnf, 30000);
  assert.equal((await app.request("/api/v1/restaurant/acomptes", { method: "POST", headers: AUTH })).status, 404);
  assert.deepEqual(vus, [["lire", RESTO, UID]]);
});

// ------------------------------------------------------------------------------------------------ lot 7b : côté client
const RESA = "22222222-2222-4222-8222-222222222222";
const VUE_CLIENT = { simulation: true, acompte: { etat: "attendu" as const, montantGnf: 30000, echeanceLe: "2026-12-20T15:00:00+00:00", payeLe: null, rembourseLe: null } };

test("client, réponse : lue strictement, aucune clé inconnue ni référence de paiement", () => {
  assert.deepEqual(lireReponseAcompteClient({ ok: true, ...VUE_CLIENT }), VUE_CLIENT);
  assert.deepEqual(lireReponseAcompteClient({ ok: true, simulation: false, acompte: null }), { simulation: false, acompte: null });
  for (const mauvais of [
    { ...VUE_CLIENT, extra: 1 },
    { simulation: "oui", acompte: null },
    { simulation: true },
    { ...VUE_CLIENT, acompte: { ...VUE_CLIENT.acompte, referenceExterne: "SIM-1" } },
    { ...VUE_CLIENT, acompte: { ...VUE_CLIENT.acompte, etat: "inconnu" } },
    { ...VUE_CLIENT, acompte: { ...VUE_CLIENT.acompte, montantGnf: 1.5 } },
  ]) assert.throws(() => lireReponseAcompteClient({ ok: true, ...mauvais }));
  assert.equal(lireReponsePaiementAcompte({ ok: true }), true);
  assert.throws(() => lireReponsePaiementAcompte({ ok: true, plus: 1 }));
  assert.throws(() => lireReponsePaiementAcompte({ ok: false }));
});

function portsClient(vus: unknown[][], surcharge: Partial<PortsAcompteClient> = {}): PortsAcompteClient {
  return {
    lireClient: async (u, r) => { vus.push(["lire", u, r]); return { etat: "ok", vue: VUE_CLIENT }; },
    payerSimulation: async (u, r) => { vus.push(["payer", u, r]); return { etat: "ok" }; },
    ...surcharge,
  };
}

test("client, service : le compte du jeton est transmis ; chaque refus de la base est traduit", async () => {
  const vus: unknown[][] = [];
  const service = creerServiceAcompteClient(portsClient(vus));
  assert.ok((await service.lire(UID, RESA)).ok);
  assert.ok((await service.payerSimulation(UID, RESA)).ok);
  assert.deepEqual(vus, [["lire", UID, RESA], ["payer", UID, RESA]]);
  const attendus: Record<string, string> = { INTROUVABLE: "INTROUVABLE", ETAT: "CONFLIT_ETAT", ECHEANCE: "CONFLIT_ETAT", REEL: "NON_AUTORISE", AUTRE: "ERREUR_SERVEUR" };
  for (const [code, erreur] of Object.entries(attendus)) {
    const refus = creerServiceAcompteClient(portsClient([], { payerSimulation: async () => ({ etat: "refus", code }), lireClient: async () => ({ etat: "refus", code }) }));
    const p = await refus.payerSimulation(UID, RESA);
    const l = await refus.lire(UID, RESA);
    assert.ok(!p.ok && !l.ok);
    assert.equal(p.ok ? "" : p.erreur.code, erreur, code);
    assert.equal(l.ok ? "" : l.erreur.code, erreur, code);
  }
});

test("client, accès : appelle les fonctions SQL avec le compte et la réservation, passe les noms en camelCase", async () => {
  const appels: unknown[] = [];
  const brut = { etat: "ok", simulation: true, acompte: { etat: "attendu", montant_gnf: 30000, echeance_le: "2026-12-20T15:00:00+00:00", paye_le: null, rembourse_le: null } };
  const acces = creerAccesAcompteClient({ admin: () => ({ rpc: async (n: string, a: unknown) => { appels.push([n, a]); return { data: n === "fn_acompte_pour_client" ? brut : { etat: "ok" }, error: null }; } }) as never });
  const l = await acces.lireClient(UID, RESA);
  assert.deepEqual(l.etat === "ok" ? l.vue : null, VUE_CLIENT);
  assert.deepEqual((await acces.payerSimulation(UID, RESA)).etat, "ok");
  assert.deepEqual(appels, [["fn_acompte_pour_client", { p_utilisateur: UID, p_reservation: RESA }], ["fn_acompte_payer_simulation", { p_utilisateur: UID, p_reservation: RESA }]]);
  const sans = creerAccesAcompteClient({ admin: () => ({ rpc: async () => ({ data: { etat: "ok", simulation: false, acompte: null }, error: null }) }) as never });
  const nul = await sans.lireClient(UID, RESA);
  assert.deepEqual(nul.etat === "ok" ? nul.vue : null, { simulation: false, acompte: null });
  const refus = creerAccesAcompteClient({ admin: () => ({ rpc: async () => ({ data: { etat: "refus", code: "REEL" }, error: null }) }) as never });
  assert.deepEqual(await refus.payerSimulation(UID, RESA), { etat: "refus", code: "REEL" });
  const panne = creerAccesAcompteClient({ admin: () => ({ rpc: async () => ({ data: null, error: { message: "x" } }) }) as never });
  await assert.rejects(() => panne.lireClient(UID, RESA));
  await assert.rejects(() => panne.payerSimulation(UID, RESA));
});

test("client, route : jeton obligatoire, identifiant mal formé = introuvable sans appel, le compte du jeton seul est transmis", async () => {
  const vus: unknown[][] = [];
  const deps = depsEssai({
    verificateurs: { strict: async (j: string) => (j === PORTEUR ? { id: UID } : null), local: async () => null },
    limiterClientApplication: async () => {},
    acompteClient: creerServiceAcompteClient(portsClient(vus)),
  } as unknown as Partial<Deps>);
  const app = creerApp(deps);
  const lire = `/api/v1/reservations/${RESA}/acompte`;
  const payer = `/api/v1/reservations/${RESA}/acompte/payer-simulation`;
  assert.equal((await app.request(lire)).status, 401);
  assert.equal((await app.request(payer, { method: "POST" })).status, 401);
  const ok = await app.request(lire, { headers: AUTH });
  assert.equal(ok.status, 200);
  assert.deepEqual(lireReponseAcompteClient(await ok.json()), VUE_CLIENT);
  const paye = await app.request(payer, { method: "POST", headers: AUTH });
  assert.equal(paye.status, 200);
  assert.equal(lireReponsePaiementAcompte(await paye.json()), true);
  assert.equal((await app.request("/api/v1/reservations/pas-un-uuid/acompte", { headers: AUTH })).status, 404);
  assert.equal((await app.request("/api/v1/reservations/pas-un-uuid/acompte/payer-simulation", { method: "POST", headers: AUTH })).status, 404);
  assert.equal((await app.request(payer, { headers: AUTH })).status, 404);
  assert.equal((await app.request(lire, { method: "POST", headers: AUTH })).status, 404);
  assert.deepEqual(vus, [["lire", UID, RESA], ["payer", UID, RESA]]);
});
