import { test } from "node:test";
import assert from "node:assert/strict";
import { lireReponseAcomptes } from "@speedfood/shared/contracts/acomptes";
import { creerApp } from "../src/app.ts";
import { creerAccesAcomptes, creerServiceAcomptes, type PortsAcomptes } from "../src/reservation/acomptes.ts";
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
