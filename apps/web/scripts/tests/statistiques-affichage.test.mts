import { test } from "node:test";
import assert from "node:assert/strict";
import { libellePeriode, libelleTaux, maximumSerie, sansDonnees, jourCourt } from "../../src/lib/reservation/statistiques";

const base = {
  demonstration: false, joursPeriode: 7 as const,
  reservations: { total: 0, enAttente: 0, confirmees: 0, refusees: 0, annulees: 0, honorees: 0, nonHonorees: 0 },
  couverts: { reserves: 0, honores: 0, nonHonores: 0 }, tauxConfirmation: null, tauxAbsence: null,
  plats: { portions: 0, top: [] }, origines: { enLigne: 0, telephone: 0, passage: 0 }, serie: [],
};

test("taux : absent = « pas assez de données », jamais 0 %", () => {
  assert.equal(libelleTaux(null), "Pas assez de données");
  assert.equal(libelleTaux(0), "0 %");
  assert.equal(libelleTaux(86), "86 %");
});

test("période : libellés", () => {
  assert.equal(libellePeriode(7), "7 derniers jours");
  assert.equal(libellePeriode(30), "30 derniers jours");
  assert.equal(libellePeriode(90), "90 derniers jours");
});

test("série : le maximum sert de base aux barres, au moins 1", () => {
  assert.equal(maximumSerie([]), 1);
  assert.equal(maximumSerie([{ jour: "2026-12-01", reservations: 0, couverts: 0 }]), 1);
  assert.equal(maximumSerie([{ jour: "2026-12-01", reservations: 3, couverts: 8 }, { jour: "2026-12-02", reservations: 5, couverts: 2 }]), 5);
});

test("période sans données : seulement quand aucune réservation", () => {
  assert.equal(sansDonnees(base), true);
  assert.equal(sansDonnees({ ...base, reservations: { ...base.reservations, total: 1 } }), false);
  assert.equal(sansDonnees({ ...base, demonstration: true }), true);
});

test("jour court : jour et mois", () => {
  assert.equal(jourCourt("2026-12-05"), "05/12");
});
