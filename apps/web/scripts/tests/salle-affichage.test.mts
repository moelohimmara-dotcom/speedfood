import { test } from "node:test";
import assert from "node:assert/strict";
import { aPlacer, grouperParZone, occupationParTable, placesManquantes } from "../../src/lib/reservation/salle";

const t = (id: string, numero: string, places: number, zone = "Salle", active = true) => ({ id, numero, places, zone, active });
const e = (id: string, creneau: string, nbPersonnes: number, statut = "confirmee") => ({ id, creneau, nbPersonnes, statut, nom: id }) as never;

test("zones : les tables d'une zone ensemble, numéros dans l'ordre naturel (2 avant 10)", () => {
  const g = grouperParZone([t("a", "10", 2), t("b", "2", 4), t("c", "T1", 4, "Terrasse"), t("d", "1", 2)]);
  assert.deepEqual(g.map((z) => [z.zone, z.tables.map((x) => x.numero)]), [["Salle", ["1", "2", "10"]], ["Terrasse", ["T1"]]]);
});

test("occupation : réservations rangées par heure sur chaque table ; une réservation sur deux tables apparaît sur les deux", () => {
  const entrees = [e("r2", "2026-12-16T20:00:00.000Z", 2), e("r1", "2026-12-16T12:00:00.000Z", 6)];
  const o = occupationParTable([{ reservationId: "r1", tableIds: ["a", "b"] }, { reservationId: "r2", tableIds: ["a"] }], entrees);
  assert.deepEqual((o.get("a") ?? []).map((x) => x.id), ["r1", "r2"]);
  assert.deepEqual((o.get("b") ?? []).map((x) => x.id), ["r1"]);
  assert.equal(o.get("zzz"), undefined);
});

test("à placer : réservations attendues sans table ; les terminées et déjà placées sont écartées", () => {
  const entrees = [e("r1", "2026-12-16T12:00:00.000Z", 2), e("r2", "2026-12-16T11:00:00.000Z", 2, "demandee"), e("r3", "2026-12-16T13:00:00.000Z", 2, "refusee"), e("r4", "2026-12-16T14:00:00.000Z", 2)];
  assert.deepEqual(aPlacer(entrees, [{ reservationId: "r4", tableIds: ["a"] }]).map((x) => x.id), ["r2", "r1"]);
});

test("places : manque signalé, jamais bloquant ; tables désactivées ou inconnues ne comptent pas", () => {
  const tables = [t("a", "1", 2), t("b", "2", 4), t("c", "3", 8, "Salle", false)];
  assert.equal(placesManquantes(tables, ["a", "b"], 5), 0);
  assert.equal(placesManquantes(tables, ["a"], 5), 3);
  assert.equal(placesManquantes(tables, ["a", "c", "zzz"], 5), 3);
  assert.equal(placesManquantes(tables, [], 2), 2);
});
