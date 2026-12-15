import { test } from "node:test";
import assert from "node:assert/strict";
import { lirePeriodeStatistiques, lireReponseStatistiques } from "@speedfood/shared/contracts/statistiques";
import { creerApp } from "../src/app.ts";
import { creerAccesStatistiques, creerServiceStatistiques, type PortsStatistiques } from "../src/reservation/statistiques.ts";
import type { Deps } from "../src/types.ts";
import { depsEssai } from "./deps-essai.ts";

/** Statistiques (SF-PIVOT-003, lot 6) : contrat, service, accès et routes. Les calculs sont joués sur base jetable par `test:statistiques`. */
const PORTEUR = "aaaaaaaa.bbbbbbbb.cccccccc";
const AUTH = { authorization: `Bearer ${PORTEUR}` };
const UID = "00000000-0000-4000-8000-00000000000a";
const RESTO = "11111111-1111-4111-8111-111111111111";

const STATS = {
  demonstration: false,
  joursPeriode: 7 as const,
  reservations: { total: 3, enAttente: 1, confirmees: 0, refusees: 0, annulees: 0, honorees: 1, nonHonorees: 1 },
  couverts: { reserves: 6, honores: 2, nonHonores: 4 },
  tauxConfirmation: 100,
  tauxAbsence: 50,
  plats: { portions: 3, top: [{ nom: "Riz gras", quantite: 3 }] },
  origines: { enLigne: 3, telephone: 0, passage: 0 },
  serie: [{ jour: "2026-12-15", reservations: 3, couverts: 6 }],
};
const BRUT = {
  etat: "ok", demonstration: false, jours_periode: 7,
  reservations: { total: 3, en_attente: 1, confirmees: 0, refusees: 0, annulees: 0, honorees: 1, non_honorees: 1 },
  couverts: { reserves: 6, honores: 2, non_honores: 4 }, taux_confirmation: 100, taux_absence: 50,
  plats: { portions: 3, top: [{ nom: "Riz gras", quantite: 3 }] }, origines: { en_ligne: 3, telephone: 0, passage: 0 },
  serie: [{ jour: "2026-12-15", reservations: 3, couverts: 6 }],
};

test("contrat : la période n'est que 7, 30 ou 90 jours (30 par défaut)", () => {
  assert.equal(lirePeriodeStatistiques(undefined), 30);
  assert.equal(lirePeriodeStatistiques("7"), 7);
  assert.equal(lirePeriodeStatistiques("90"), 90);
  for (const mauvais of ["15", "0", "-7", "7.5", "abc", "", "30 ", "1e2"]) assert.equal(lirePeriodeStatistiques(mauvais), null, mauvais);
});

test("réponse : lue strictement ; les taux peuvent être absents (null), jamais inventés", () => {
  const ok = lireReponseStatistiques({ ok: true, ...STATS });
  assert.equal(ok.reservations.total, 3);
  const sans = lireReponseStatistiques({ ok: true, ...STATS, tauxConfirmation: null, tauxAbsence: null });
  assert.equal(sans.tauxAbsence, null);
  for (const mauvais of [{ ...STATS, extra: 1 }, { ...STATS, tauxAbsence: "50" }, { ...STATS, joursPeriode: 15 }, { ...STATS, serie: [{ jour: "demain", reservations: 1, couverts: 1 }] }, { ...STATS, reservations: { ...STATS.reservations, total: "3" } }]) {
    assert.throws(() => lireReponseStatistiques({ ok: true, ...mauvais }));
  }
});

const ctx = { supabase: {}, restaurantId: RESTO } as never;
function ports(vus: unknown[][], surcharge: Partial<PortsStatistiques> = {}): PortsStatistiques {
  return { lire: async (restaurantId, operateur, jours) => { vus.push(["lire", restaurantId, operateur, jours]); return { etat: "ok", statistiques: STATS }; }, ...surcharge };
}

test("service : restaurant du contexte, opérateur du jeton, période validée ; refus de la base traduits", async () => {
  const vus: unknown[][] = [];
  const s = creerServiceStatistiques(ports(vus));
  const lu = await s.lire(ctx, UID, 7);
  assert.ok(lu.ok);
  assert.deepEqual(vus[0], ["lire", RESTO, UID, 7]);
  const refuse = creerServiceStatistiques(ports([], { lire: async () => ({ etat: "refus", code: "NON_MEMBRE" }) }));
  const r = await refuse.lire(ctx, UID, 30);
  assert.ok(!r.ok);
  assert.equal(r.erreur.code, "NON_AUTORISE");
});

test("accès : appelle la fonction SQL et passe les noms en camelCase", async () => {
  const appels: unknown[] = [];
  const acces = creerAccesStatistiques({ admin: () => ({ rpc: async (n: string, a: unknown) => { appels.push([n, a]); return { data: BRUT, error: null }; } }) as never });
  const r = await acces.lire(RESTO, UID, 7);
  assert.deepEqual(appels, [["fn_statistiques_reservations", { p_restaurant_id: RESTO, p_operateur: UID, p_jours: 7 }]]);
  assert.ok(r.etat === "ok");
  assert.deepEqual(r.etat === "ok" ? r.statistiques : null, STATS);
});

test("routes : sans jeton 401, période refusée 400 avant le service, jamais de restaurant dans l'adresse", async () => {
  const vus: unknown[][] = [];
  const deps = depsEssai({
    verificateurs: { strict: async (j: string) => (j === PORTEUR ? { id: UID } : null), local: async () => null },
    restaurant: { contexte: async () => ({ supabase: {}, restaurantId: RESTO }) },
    statistiques: creerServiceStatistiques(ports(vus)),
  } as unknown as Partial<Deps>);
  const app = creerApp(deps);
  const lire = (q: string, entetes: Record<string, string> = AUTH) => app.request(`/api/v1/restaurant/statistiques${q}`, { headers: entetes });
  assert.equal((await lire("", {})).status, 401);
  assert.equal((await lire("?jours=15")).status, 400);
  assert.deepEqual(vus, []);
  const ok = await lire("?jours=7");
  assert.equal(ok.status, 200);
  const corps = (await ok.json()) as { ok: boolean; reservations: { total: number } };
  assert.equal(corps.reservations.total, 3);
  assert.equal((await lire("")).status, 200);
  assert.deepEqual(vus.map((v) => v[3]), [7, 30]);
});
