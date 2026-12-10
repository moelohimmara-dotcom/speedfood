import { test } from "node:test";
import assert from "node:assert/strict";
import { composerLibelleOffre, lireCorpsCreationOffre, lireIdsReservations, lireReponseOffresDuJour, lireReponseOffreRestaurant, lireReponseOffresDeReservations } from "@speedfood/shared/contracts/offres-creneau";
import { lireCorpsCreationReservation, lireReponseCreationReservation } from "@speedfood/shared/contracts/reservation";
import { creerApp } from "../src/app.ts";
import { creerAccesReservationClient } from "../src/reservation/acces.ts";
import { creerServiceReservationClient } from "../src/reservation/client.ts";
import { creerServiceOffres, type PortsOffres } from "../src/reservation/offres.ts";
import type { ContexteRestaurant, Deps } from "../src/types.ts";
import { depsEssai } from "./deps-essai.ts";
import { CRENEAU, MAINTENANT, RESTO_1, TEL_A, UID_A, baseReservations } from "./reservation-base-factice.ts";

/** Lot 1b The Fork : contrat des offres, service (interrupteur, refus), offre facultative à la réservation, routes additives (aucune réponse existante ne change). */
const OFFRE = "dddddddd-0000-4000-8000-000000000001";
const RES = "aaaaaaaa-0000-4000-8000-000000000001";
const CORPS_REMISE = { type: "remise_pourcentage", pourcentage: 20, portee: "hors_boissons", jours: [5, 1, 1], heureDebutMin: 900, heureFinMin: 1020, couvertsParJour: 10, debutLe: "2026-11-12", finLe: "2026-12-12" };
const CTX: ContexteRestaurant = { supabase: {}, utilisateurId: UID_A, restaurantId: RESTO_1, role: "manager" };
const offreRestaurant = (surcharge: Record<string, unknown> = {}) => ({
  id: OFFRE, libelle: "-20 % sur la carte, hors boissons", arretee: false, type: "remise_pourcentage", pourcentage: 20, portee: "hors_boissons", articleOffert: null,
  jours: [1, 5], heureDebutMin: 900, heureFinMin: 1020, couvertsParJour: 10, personnesMin: 1, debutLe: "2026-11-12", finLe: "2026-12-12", ...surcharge,
});

test("1b contrat : une remise valide est lue (jours triés sans doublon, minimum 1 par défaut) ; libellé composé par le serveur", () => {
  const r = lireCorpsCreationOffre(CORPS_REMISE);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.valeurs.jours, [1, 5]);
  assert.equal(r.valeurs.personnesMin, 1);
  assert.equal(composerLibelleOffre(r.valeurs), "-20 % sur la carte, hors boissons");
  assert.equal(composerLibelleOffre({ type: "article_offert", pourcentage: null, portee: null, articleOffert: "Une boisson", personnesMin: 2 }), "Offert : Une boisson (dès 2 personnes)");
});

test("1b contrat : les corps douteux sont refusés (type hors lot 1, palier, plage, dates, clé inconnue, mélange des types)", () => {
  const refuse = (surcharge: Record<string, unknown>) => assert.equal(lireCorpsCreationOffre({ ...CORPS_REMISE, ...surcharge }).ok, false, JSON.stringify(surcharge));
  refuse({ type: "menu_prix_fixe" });
  refuse({ pourcentage: 22 });
  refuse({ portee: "plats_choisis" });
  refuse({ heureDebutMin: 540 });
  refuse({ heureFinMin: 1395 });
  refuse({ heureDebutMin: 1020, heureFinMin: 900 });
  refuse({ heureFinMin: 1010 });
  refuse({ jours: [] });
  refuse({ jours: [0] });
  refuse({ couvertsParJour: 0 });
  refuse({ personnesMin: 13 });
  refuse({ finLe: "2026-11-11" });
  refuse({ finLe: "2027-03-01" });
  refuse({ restaurantId: RESTO_1 });
  refuse({ articleOffert: "Une boisson" });
  assert.equal(lireCorpsCreationOffre({ ...CORPS_REMISE, type: "article_offert", pourcentage: null, portee: null, articleOffert: "Une boisson" }).ok, true);
  assert.equal(lireCorpsCreationOffre({ ...CORPS_REMISE, type: "article_offert", portee: null, articleOffert: "Une boisson" }).ok, false, "pourcentage avec un article offert");
});

test("1b contrat : la demande de réservation accepte une offre FACULTATIVE ; absente, la demande est identique à celle d'avant", () => {
  const base = { restaurantId: RESTO_1, creneau: "2026-11-12T19:00:00Z", nbPersonnes: 2, nom: "Aminata Camara", telephone: "620000001" };
  const sans = lireCorpsCreationReservation(base);
  assert.ok(sans.ok && !Object.hasOwn(sans.valeurs, "offreId"));
  const avecNull = lireCorpsCreationReservation({ ...base, offreId: null });
  assert.ok(avecNull.ok && !Object.hasOwn(avecNull.valeurs, "offreId"));
  const avec = lireCorpsCreationReservation({ ...base, offreId: OFFRE.toUpperCase() });
  assert.ok(avec.ok && avec.valeurs.offreId === OFFRE);
  assert.equal(lireCorpsCreationReservation({ ...base, offreId: "abc" }).ok, false);
});

test("1b contrat : liste d'identifiants (UUID, 200 au plus) et lectures strictes des réponses", () => {
  assert.deepEqual(lireIdsReservations(`${RES},${RES.toUpperCase()}`), [RES]);
  assert.equal(lireIdsReservations("x"), null);
  assert.equal(lireIdsReservations(""), null);
  assert.equal(lireIdsReservations(Array.from({ length: 201 }, (_, i) => `aaaaaaaa-0000-4000-8000-${String(i).padStart(12, "0")}`).join(",")), null);
  assert.equal(lireReponseOffreRestaurant({ ok: true, offre: offreRestaurant() }).id, OFFRE);
  assert.throws(() => lireReponseOffreRestaurant({ ok: true, offre: { ...offreRestaurant(), commission: 1 } }));
  assert.deepEqual(lireReponseOffresDeReservations({ ok: true, offres: [{ reservationId: RES, offre: "Offert : Une boisson" }] }), [{ reservationId: RES, offre: "Offert : Une boisson" }]);
  assert.throws(() => lireReponseOffresDuJour({ ok: true, restaurantId: RESTO_1, jour: "2026-11-12", offres: [{ id: OFFRE }] }));
});

// ---------- réservation avec offre ----------

function serviceClient(options: { ouvertes?: boolean | "panne"; reponseRpc?: unknown } = {}) {
  const base = baseReservations(options.reponseRpc === undefined ? {} : { reponseRpc: options.reponseRpc });
  const ports = { maintenant: () => MAINTENANT, ...creerAccesReservationClient({ client: () => base.client as never }) };
  const ouvertes = options.ouvertes === undefined ? undefined : options.ouvertes === "panne" ? async () => { throw new Error("panne"); } : async () => options.ouvertes === true;
  return { base, service: creerServiceReservationClient(ouvertes ? { ...ports, offresOuvertes: ouvertes } : ports) };
}
const DEMANDE = { restaurantId: RESTO_1, creneau: CRENEAU, nbPersonnes: 2, nom: "Aminata Camara", telephone: TEL_A, note: null };
const appelsRpc = (base: ReturnType<typeof baseReservations>) => base.operations.filter((o) => o.op === "rpc");

test("1b réservation : sans offre, l'appel à la base est EXACTEMENT celui d'avant (aucun paramètre d'offre)", async () => {
  const { base, service } = serviceClient({ ouvertes: true });
  const r = await service.creer(UID_A, DEMANDE);
  assert.equal(r.ok, true);
  assert.equal(Object.hasOwn(appelsRpc(base)[0].valeurs as object, "p_offre_id"), false);
});

test("1b réservation : une offre envoyée alors que les offres sont coupées (ou l'interrupteur illisible, ou non câblé) est refusée AVANT la base", async () => {
  for (const ouvertes of [false, "panne", undefined] as const) {
    const { base, service } = serviceClient({ ouvertes });
    const r = await service.creer(UID_A, { ...DEMANDE, offreId: OFFRE });
    assert.equal(r.ok, false, String(ouvertes));
    if (!r.ok) assert.equal(r.erreur.code, "CONFLIT_ETAT");
    assert.equal(appelsRpc(base).length, 0, "aucun appel à la base");
  }
});

test("1b réservation : offres ouvertes, l'offre est passée à la fonction SQL ; ses refus deviennent des erreurs claires", async () => {
  const { base, service } = serviceClient({ ouvertes: true, reponseRpc: { etat: "refus", code: "OFFRE_COMPLETE" } });
  const r = await service.creer(UID_A, { ...DEMANDE, offreId: OFFRE });
  assert.equal((appelsRpc(base)[0].valeurs as Record<string, unknown>).p_offre_id, OFFRE);
  assert.ok(!r.ok && /complète/.test(r.erreur.message));
});

// ---------- service des offres ----------

function portsOffres(surcharge: Partial<PortsOffres> = {}) {
  const ecritures: string[] = [];
  const ports: PortsOffres = {
    maintenant: () => MAINTENANT,
    ouvertes: async () => true,
    bornes: async () => ({ min: 10, max: 50 }),
    lister: async () => [offreRestaurant() as never],
    lire: async () => offreRestaurant() as never,
    creer: async (_r, _u, _v, libelle) => { ecritures.push("creer:" + libelle); return { ok: true, id: OFFRE }; },
    arreter: async () => { ecritures.push("arreter"); },
    duJour: async () => [{ id: OFFRE, type: "remise_pourcentage", libelle: "-20 % sur toute la carte", heureDebutMin: 900, heureFinMin: 1020, personnesMin: 1, placesRestantes: 4 }],
    deReservationsClient: async () => [],
    deReservationsRestaurant: async () => [],
    ...surcharge,
  };
  return { ecritures, service: creerServiceOffres(ports) };
}
const valeurs = () => { const r = lireCorpsCreationOffre(CORPS_REMISE); if (!r.ok) throw new Error(); return r.valeurs; };

test("1b offres : coupées (ou illisibles), le restaurateur est refusé sans écriture et les offres du jour sont vides", async () => {
  for (const ouvertes of [async () => false, async () => { throw new Error("panne"); }]) {
    const { ecritures, service } = portsOffres({ ouvertes });
    for (const r of [await service.lister(CTX), await service.creer(CTX, valeurs()), await service.arreter(CTX, OFFRE)]) assert.ok(!r.ok && r.erreur.code === "CONFLIT_ETAT");
    const j = await service.duJour(RESTO_1, null);
    assert.ok(j.ok && j.offres.length === 0 && j.jour === "2026-11-10");
    assert.deepEqual(ecritures, []);
  }
});

test("1b offres : création avec le libellé composé par le serveur et le restaurant du contexte ; refus traduits", async () => {
  const vus: string[] = [];
  const { ecritures, service } = portsOffres({ lire: async (r) => { vus.push(r); return offreRestaurant() as never; } });
  const r = await service.creer(CTX, valeurs());
  assert.ok(r.ok);
  assert.deepEqual(ecritures, ["creer:-20 % sur la carte, hors boissons"]);
  assert.deepEqual(vus, [RESTO_1]);
  const refus = async (resultat: Awaited<ReturnType<PortsOffres["creer"]>>) => { const s = portsOffres({ creer: async () => resultat }).service; return s.creer(CTX, valeurs()); };
  const bornes = await refus({ ok: false, code: "POURCENTAGE_HORS_BORNES", min: 10, max: 40 });
  assert.ok(!bornes.ok && bornes.erreur.message === "La remise doit être comprise entre 10 et 40 %.");
  const chevauche = await refus({ ok: false, code: "CHEVAUCHEMENT" });
  assert.ok(!chevauche.ok && chevauche.erreur.code === "CONFLIT_ETAT");
  const passee = await refus({ ok: false, code: "DATE_PASSEE" });
  assert.ok(!passee.ok && passee.erreur.code === "VALIDATION");
});

test("1b offres : arrêter une offre déjà arrêtée ne réécrit rien ; une offre inconnue est introuvable", async () => {
  const deja = portsOffres({ lire: async () => offreRestaurant({ arretee: true }) as never });
  assert.ok((await deja.service.arreter(CTX, OFFRE)).ok);
  assert.deepEqual(deja.ecritures, []);
  const inconnue = portsOffres({ lire: async () => null });
  const r = await inconnue.service.arreter(CTX, OFFRE);
  assert.ok(!r.ok && r.erreur.code === "INTROUVABLE");
});

test("1b offres : liste avec les bornes de la remise réglées par l'équipe ; jour invalide refusé", async () => {
  const { service } = portsOffres({ bornes: async () => ({ min: 15, max: 40 }) });
  const r = await service.lister(CTX);
  assert.ok(r.ok && r.remiseMin === 15 && r.remiseMax === 40 && r.offres.length === 1);
  const j = await service.duJour(RESTO_1, "2026-02-30");
  assert.ok(!j.ok && j.erreur.code === "VALIDATION");
});

// ---------- routes ----------

const PORTEUR = "aaaaaaaa.bbbbbbbb.cccccccc";
const AUTH = { authorization: `Bearer ${PORTEUR}` };
function banc(offres: Partial<Deps["offres"]> = {}) {
  const appels: string[] = [];
  const ok = (v: object) => ({ ok: true as const, ...v }) as never;
  const deps = depsEssai({
    verificateurs: { strict: async (j) => (j === PORTEUR ? { id: UID_A } : null), local: async () => null },
    limiterClientApplication: async () => { appels.push("limite"); },
    limiterDisponibiliteReservation: async () => { appels.push("limite-adresse"); },
    restaurant: { ...depsEssai().restaurant, contexte: async () => { appels.push("contexte"); return CTX; } },
    reservations: { ...depsEssai().reservations, lire: async () => { appels.push("lire-reservation"); return ok({ reservation: {} }); } },
    offres: {
      duJour: async (id, jour) => { appels.push(`duJour:${id}:${jour}`); return ok({ jour: "2026-11-12", offres: [] }); },
      lister: async () => ok({ offres: [offreRestaurant()], remiseMin: 10, remiseMax: 50 }),
      creer: async (_c, v) => { appels.push("creer:" + v.pourcentage); return ok({ offre: offreRestaurant() }); },
      arreter: async (_c, id) => { appels.push("arreter:" + id); return ok({ offre: offreRestaurant({ arretee: true }) }); },
      deReservationsClient: async (u, ids) => { appels.push(`client:${u}:${ids.length}`); return ok({ offres: [{ reservationId: RES, offre: "Offert : Une boisson" }] }); },
      deReservationsRestaurant: async (_c, ids) => { appels.push(`resto:${ids.length}`); return ok({ offres: [] }); },
      ...offres,
    },
  });
  return { app: creerApp(deps), appels };
}

test("1b routes : les offres du jour sont PUBLIQUES (plafond par adresse d'abord) et lues strictement", async () => {
  const b = banc();
  const r = await b.app.request(`/api/v1/reservations/restaurants/${RESTO_1.toUpperCase()}/offres?jour=2026-11-12`);
  assert.equal(r.status, 200);
  assert.deepEqual(lireReponseOffresDuJour(await r.json()).offres, []);
  assert.deepEqual(b.appels, ["limite-adresse", `duJour:${RESTO_1}:2026-11-12`]);
  assert.equal((await b.app.request("/api/v1/reservations/restaurants/x/offres")).status, 400);
});

test("1b routes : `/reservations/offres` est la route des offres (jamais lue comme un identifiant), jeton strict exigé", async () => {
  const b = banc();
  assert.equal((await b.app.request(`/api/v1/reservations/offres?ids=${RES}`)).status, 401);
  const r = await b.app.request(`/api/v1/reservations/offres?ids=${RES}`, { headers: AUTH });
  assert.equal(r.status, 200);
  assert.equal(lireReponseOffresDeReservations(await r.json()).length, 1);
  assert.ok(b.appels.includes(`client:${UID_A}:1`) && !b.appels.includes("lire-reservation"));
  assert.equal((await b.app.request("/api/v1/reservations/offres?ids=x", { headers: AUTH })).status, 400);
});

test("1b routes : le restaurateur crée (201), liste, arrête et lit les offres de ses réservations ; le contexte passe avant le corps", async () => {
  const b = banc();
  const post = (corps: unknown) => b.app.request("/api/v1/restaurant/offres", { method: "POST", headers: { ...AUTH, "content-type": "application/json" }, body: JSON.stringify(corps) });
  const cree = await post(CORPS_REMISE);
  assert.equal(cree.status, 201);
  assert.equal(lireReponseOffreRestaurant(await cree.json()).id, OFFRE);
  assert.deepEqual(b.appels.slice(0, 2), ["contexte", "creer:20"]);
  assert.equal((await post({ ...CORPS_REMISE, restaurantId: RESTO_1 })).status, 400, "aucun restaurant dans le corps");
  assert.equal((await b.app.request("/api/v1/restaurant/offres", { headers: AUTH })).status, 200);
  const arret = await b.app.request(`/api/v1/restaurant/offres/${OFFRE}/arreter`, { method: "POST", headers: AUTH });
  assert.equal(lireReponseOffreRestaurant(await arret.json()).arretee, true);
  assert.equal((await b.app.request(`/api/v1/restaurant/offres/reservations?ids=${RES}`, { headers: AUTH })).status, 200);
  assert.equal((await b.app.request("/api/v1/restaurant/offres", {})).status, 401);
});

test("1b compatibilité : la réponse de création d'une réservation reste lisible par l'application installée (aucune clé d'offre)", async () => {
  const { service } = serviceClient({ ouvertes: true });
  const r = await service.creer(UID_A, DEMANDE);
  assert.ok(r.ok);
  assert.doesNotThrow(() => lireReponseCreationReservation({ ok: true, reservation: r.reservation, idempotent: false }));
});
