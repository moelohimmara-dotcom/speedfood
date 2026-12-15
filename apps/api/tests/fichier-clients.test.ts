import { test } from "node:test";
import assert from "node:assert/strict";
import { lireCorpsNoteClient, lireReponseFichierClients } from "@speedfood/shared/contracts/fichier-clients";
import { creerApp } from "../src/app.ts";
import { creerAccesFichierClients, creerServiceFichierClients, type PortsFichierClients } from "../src/reservation/fichier-clients.ts";
import type { Deps } from "../src/types.ts";
import { depsEssai } from "./deps-essai.ts";

/** Fichier clients (SF-PIVOT-003, lot 5) : contrat, service, accès et routes. Le cloisonnement des données est joué sur base jetable par `test:fichier-clients` et `test:cloisonnement`. */
const PORTEUR = "aaaaaaaa.bbbbbbbb.cccccccc";
const AUTH = { authorization: `Bearer ${PORTEUR}` };
const UID = "00000000-0000-4000-8000-00000000000a";
const RESTO = "11111111-1111-4111-8111-111111111111";
const TEL = "+224620000001";
const CLIENT = { telephone: TEL, nom: "Aminata", visites: 2, absences: 1, aVenir: 1, derniereVenue: "2026-12-05T19:00:00.000Z", plats: [{ nom: "Riz gras", quantite: 3 }], note: null };

test("contrat : une note = numéro guinéen + texte de 300 caractères au plus (vide = suppression), aucune clé en trop, jamais de restaurant", () => {
  const ok = lireCorpsNoteClient({ telephone: TEL, note: "  Allergique  " });
  assert.ok(ok.ok);
  assert.deepEqual(ok.valeurs, { telephone: TEL, note: "Allergique" });
  assert.ok(lireCorpsNoteClient({ telephone: TEL, note: "" }).ok);
  const mauvais = [{ telephone: "620000001", note: "x" }, { telephone: TEL }, { telephone: TEL, note: 3 }, { telephone: TEL, note: "x".repeat(301) }, { telephone: TEL, note: "x", restaurantId: RESTO }, { note: "x" }];
  for (const corps of mauvais) assert.equal(lireCorpsNoteClient(corps).ok, false, JSON.stringify(corps));
});

test("réponse : lue strictement (clé en trop, type faux ou plat mal formé = panne)", () => {
  const ok = lireReponseFichierClients({ ok: true, clients: [CLIENT] });
  assert.equal(ok.clients[0].plats[0].nom, "Riz gras");
  assert.equal(lireReponseFichierClients({ ok: true, clients: [{ ...CLIENT, derniereVenue: null, note: "N" }] }).clients[0].note, "N");
  for (const mauvais of [{ ...CLIENT, restaurantId: RESTO }, { ...CLIENT, visites: "2" }, { ...CLIENT, plats: [{ nom: "x" }] }, { ...CLIENT, telephone: "abc" }]) {
    assert.throws(() => lireReponseFichierClients({ ok: true, clients: [mauvais] }));
  }
});

function ports(vus: unknown[][], surcharge: Partial<PortsFichierClients> = {}): PortsFichierClients {
  return {
    lire: async (restaurantId, operateur) => { vus.push(["lire", restaurantId, operateur]); return { etat: "ok", clients: [CLIENT] }; },
    noter: async (restaurantId, operateur, tel, note) => { vus.push(["noter", restaurantId, operateur, tel, note]); return { etat: "notee" }; },
    ...surcharge,
  };
}
const ctx = { supabase: {}, restaurantId: RESTO } as never;

test("service : le restaurant vient du contexte, l'opérateur du jeton ; les refus de la base deviennent des messages", async () => {
  const vus: unknown[][] = [];
  const s = creerServiceFichierClients(ports(vus, { noter: async () => ({ etat: "refus", code: "CLIENT" }) }));
  const lu = await s.lire(ctx, UID);
  assert.ok(lu.ok);
  assert.equal(lu.clients.length, 1);
  assert.deepEqual(vus[0], ["lire", RESTO, UID]);
  const n = await s.noter(ctx, UID, TEL, "x");
  assert.ok(!n.ok);
  assert.equal(n.erreur.code, "INTROUVABLE");
  const refuse = creerServiceFichierClients(ports([], { lire: async () => ({ etat: "refus", code: "NON_MEMBRE" }) }));
  const r = await refuse.lire(ctx, UID);
  assert.ok(!r.ok);
  assert.equal(r.erreur.code, "NON_AUTORISE");
});

test("accès : les deux appels passent par les fonctions SQL avec le restaurant du contexte", async () => {
  const appels: unknown[] = [];
  const acces = creerAccesFichierClients({
    admin: () => ({ rpc: async (n: string, a: unknown) => { appels.push([n, a]); return { data: n === "fn_fichier_clients" ? { etat: "ok", clients: [{ telephone: TEL, nom: "A", visites: 1, absences: 0, a_venir: 0, derniere_venue: null, plats: [], note: null }] } : { etat: "notee" }, error: null }; } }) as never,
  });
  const lu = await acces.lire(RESTO, UID);
  assert.ok(lu.etat === "ok");
  assert.equal(lu.etat === "ok" && lu.clients[0].aVenir, 0, "a_venir est renommé aVenir");
  await acces.noter(RESTO, UID, TEL, "n");
  assert.deepEqual(appels, [
    ["fn_fichier_clients", { p_restaurant_id: RESTO, p_operateur: UID }],
    ["fn_noter_client", { p_restaurant_id: RESTO, p_operateur: UID, p_telephone: TEL, p_note: "n" }],
  ]);
});

test("routes : sans jeton 401, corps refusé avant le service", async () => {
  const vus: unknown[][] = [];
  const deps = depsEssai({
    verificateurs: { strict: async (j: string) => (j === PORTEUR ? { id: UID } : null), local: async () => null },
    restaurant: { contexte: async () => ({ supabase: {}, restaurantId: RESTO }) },
    fichierClients: creerServiceFichierClients(ports(vus)),
  } as unknown as Partial<Deps>);
  const app = creerApp(deps);
  const envoyer = (methode: string, chemin: string, corps: unknown, entetes: Record<string, string> = AUTH) =>
    app.request(`/api/v1/restaurant/fichier-clients${chemin}`, { method: methode, headers: { "content-type": "application/json", ...entetes }, body: corps === undefined ? undefined : JSON.stringify(corps) });
  assert.equal((await envoyer("GET", "", undefined, {})).status, 401);
  assert.equal((await envoyer("PUT", "/note", { telephone: TEL, note: "x" }, {})).status, 401);
  assert.equal((await envoyer("PUT", "/note", { telephone: TEL, note: "x", restaurantId: RESTO })).status, 400);
  assert.deepEqual(vus, []);
  const lu = await envoyer("GET", "", undefined);
  assert.equal(lu.status, 200);
  const corps = (await lu.json()) as { ok: boolean; clients: unknown[] };
  assert.equal(corps.clients.length, 1);
  assert.equal((await envoyer("PUT", "/note", { telephone: TEL, note: "x" })).status, 200);
  assert.deepEqual(vus[1], ["noter", RESTO, UID, TEL, "x"]);
});
