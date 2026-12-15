import { test } from "node:test";
import assert from "node:assert/strict";
import { libelleEtatAcompte, aTraiter, ordreEtat } from "../../src/lib/reservation/acomptes";

const base = { reference: "SF-R-ABCDE", creneau: "2026-12-20T19:00:00+00:00", nbPersonnes: 2, statut: "confirmee", montantGnf: 30000, echeanceLe: null, payeLe: null };

test("libellés : chaque état dit ce qui se passe, sans jargon", () => {
  assert.equal(libelleEtatAcompte("attendu"), "Acompte attendu");
  assert.equal(libelleEtatAcompte("paye"), "Acompte payé");
  assert.equal(libelleEtatAcompte("a_rembourser"), "À rembourser au client");
  assert.equal(libelleEtatAcompte("rembourse"), "Remboursé");
  assert.equal(libelleEtatAcompte("conserve"), "Conservé (absence ou annulation tardive)");
  assert.equal(libelleEtatAcompte("non_requis"), "Aucun acompte");
});

test("à traiter : les acomptes attendus et à rembourser seulement", () => {
  const liste = [{ ...base, etat: "attendu" as const }, { ...base, etat: "paye" as const }, { ...base, etat: "a_rembourser" as const }, { ...base, etat: "conserve" as const }];
  assert.equal(aTraiter(liste), 2);
  assert.equal(aTraiter([]), 0);
});

test("ordre : à rembourser, attendu, payé, conservé, remboursé", () => {
  const etats = ["rembourse", "conserve", "paye", "attendu", "a_rembourser"] as const;
  assert.deepEqual([...etats].sort((a, b) => ordreEtat(a) - ordreEtat(b)), ["a_rembourser", "attendu", "paye", "conserve", "rembourse"]);
});
