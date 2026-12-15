import { test } from "node:test";
import assert from "node:assert/strict";
import { lireCorpsSaisieCarnet, lireReponseCarnet } from "@speedfood/shared/contracts/carnet";
import { creerApp } from "../src/app.ts";
import { creerAccesCarnet, creerServiceCarnet } from "../src/reservation/carnet.ts";
import type { Deps } from "../src/types.ts";
import { depsEssai } from "./deps-essai.ts";

/** Carnet du jour (SF-PIVOT-003, lot 3) : contrat, routes et service. Les règles de la saisie sont jouées sur une base jetable par `test:carnet`. */
const PORTEUR = "aaaaaaaa.bbbbbbbb.cccccccc";
const AUTH = { authorization: `Bearer ${PORTEUR}` };
const UID = "00000000-0000-4000-8000-00000000000a";
const RESTO = "11111111-1111-4111-8111-111111111111";
const APPEL = { origine: "telephone", nom: "Mamadou Bah", telephone: "620 00 00 01", nbPersonnes: 3, creneau: "2026-11-12T19:00:00Z" };
const ENTREE = {
  id: "aaaaaaaa-0000-4000-8000-000000000001", reference: "SF-R-AAAAA", creneau: "2026-11-12T19:00:00.000Z", nbPersonnes: 2, nom: "Passage", telephone: null,
  note: null, statut: "confirmee" as const, motif: null, creeLe: "2026-11-12T18:00:00.000Z", origine: "passage" as const,
};

test("saisie : numéro exigé pour un appel, facultatif pour un passage ; jamais de restaurant ni d'opérateur dans le corps", () => {
  const a = lireCorpsSaisieCarnet(APPEL);
  assert.ok(a.ok);
  assert.equal(a.valeurs.telephone, "+224620000001");
  const p = lireCorpsSaisieCarnet({ origine: "passage", nom: "  ", nbPersonnes: 2, creneau: "2026-11-12T19:00:00Z" });
  assert.ok(p.ok);
  assert.deepEqual([p.valeurs.nom, p.valeurs.telephone, p.valeurs.note], ["Client de passage", null, null]);
  const mauvais = [
    { ...APPEL, telephone: null }, { ...APPEL, telephone: "12" }, { ...APPEL, origine: "en_ligne" }, { ...APPEL, restaurantId: RESTO }, { ...APPEL, nbPersonnes: 13 },
    { ...APPEL, creneau: "2026-11-12T19:05:00Z" }, { ...APPEL, nom: "" },
  ];
  for (const corps of mauvais) assert.equal(lireCorpsSaisieCarnet(corps).ok, false, JSON.stringify(corps));
});

test("réponse : une entrée sans téléphone est lue ; une clé en trop est refusée", () => {
  const lue = lireReponseCarnet({ ok: true, jour: "2026-11-12", entrees: [{ ...ENTREE, actionsPossibles: ["honoree"] }] });
  assert.equal(lue.entrees[0].telephone, null);
  assert.throws(() => lireReponseCarnet({ ok: true, jour: "2026-11-12", entrees: [{ ...ENTREE, actionsPossibles: [], compte: UID }] }));
});

test("service : le restaurant est celui de l'appartenance, l'opérateur celui du jeton ; un refus de la base devient un message", async () => {
  const vus: unknown[][] = [];
  const service = creerServiceCarnet({
    maintenant: () => new Date("2026-11-12T18:00:00Z"),
    lireJour: async (_client, restaurantId) => { vus.push(["lire", restaurantId]); return [ENTREE]; },
    saisir: async (restaurantId, operateur) => { vus.push(["saisir", restaurantId, operateur]); return { etat: "refus", code: "CAPACITE" }; },
  });
  const ctx = { supabase: {}, restaurantId: RESTO } as never;
  const liste = await service.lire(ctx, null);
  assert.ok(liste.ok);
  assert.equal(liste.jour, "2026-11-12");
  assert.ok(liste.entrees[0].actionsPossibles.length >= 0);
  const saisie = lireCorpsSaisieCarnet(APPEL);
  assert.ok(saisie.ok);
  const r = await service.saisir(ctx, UID, saisie.valeurs);
  assert.ok(!r.ok);
  assert.match(r.erreur.message, /place/i);
  assert.deepEqual(vus, [["lire", RESTO], ["saisir", RESTO, UID]]);
});

test("accès : la saisie passe par la fonction SQL, arguments nommés un par un", async () => {
  const appels: unknown[] = [];
  const acces = creerAccesCarnet({ admin: () => ({ rpc: async (nom: string, args: unknown) => { appels.push([nom, args]); return { data: { etat: "creee", id: ENTREE.id }, error: null }; } }) as never });
  await acces.saisir(RESTO, UID, { origine: "passage", nom: "Passage", telephone: null, nbPersonnes: 2, creneau: ENTREE.creneau, note: null });
  assert.deepEqual(appels, [["fn_creer_reservation_saisie", { p_restaurant_id: RESTO, p_operateur: UID, p_origine: "passage", p_nom: "Passage", p_telephone: null, p_nb_personnes: 2, p_creneau: ENTREE.creneau, p_note: null }]]);
});

test("routes : sans jeton, 401 et rien n'est appelé ; corps refusé avant le service", async () => {
  const vus: string[] = [];
  const deps = depsEssai({
    verificateurs: { strict: async (j: string) => (j === PORTEUR ? { id: UID } : null), local: async () => null },
    restaurant: { contexte: async () => ({ supabase: {}, restaurantId: RESTO }) },
    carnet: {
      lire: async () => { vus.push("lire"); return { ok: true, jour: "2026-11-12", entrees: [] }; },
      saisir: async () => { vus.push("saisir"); return { ok: true }; },
    },
  } as unknown as Partial<Deps>);
  const app = creerApp(deps);
  const poster = (corps: unknown, entetes: Record<string, string>) => app.request("/api/v1/restaurant/carnet", { method: "POST", headers: { "content-type": "application/json", ...entetes }, body: JSON.stringify(corps) });
  assert.equal((await app.request("/api/v1/restaurant/carnet")).status, 401);
  assert.equal((await poster(APPEL, {})).status, 401);
  assert.equal((await poster({ ...APPEL, restaurantId: RESTO }, AUTH)).status, 400);
  assert.deepEqual(vus, []);
  assert.equal((await app.request("/api/v1/restaurant/carnet?jour=2026-11-12", { headers: AUTH })).status, 200);
  assert.equal((await poster(APPEL, AUTH)).status, 201);
  assert.deepEqual(vus, ["lire", "saisir"]);
});
