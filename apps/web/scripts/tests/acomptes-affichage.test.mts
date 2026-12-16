import { test } from "node:test";
import assert from "node:assert/strict";
import { libelleEtatAcompte, aTraiter, ordreEtat, libelleEtatAcompteClient, peutPayerEnSimulation, validerReferenceRemboursement } from "../../src/lib/reservation/acomptes";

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

test("client : libellés dans ses mots, jamais ceux du restaurant", () => {
  assert.equal(libelleEtatAcompteClient("attendu"), "À payer");
  assert.equal(libelleEtatAcompteClient("paye"), "Payé");
  assert.equal(libelleEtatAcompteClient("a_rembourser"), "Remboursement en cours");
  assert.equal(libelleEtatAcompteClient("rembourse"), "Remboursé");
  assert.equal(libelleEtatAcompteClient("conserve"), "Gardé par le restaurant");
  assert.equal(libelleEtatAcompteClient("non_requis"), "Aucun acompte");
});

test("paiement de démonstration : seulement si la simulation est ouverte ET l'acompte attendu", () => {
  const acompte = (etat: "attendu" | "paye") => ({ etat, montantGnf: 30000, echeanceLe: "2026-12-20T15:00:00+00:00", payeLe: null, rembourseLe: null });
  assert.equal(peutPayerEnSimulation({ simulation: true, acompte: acompte("attendu") }), true);
  assert.equal(peutPayerEnSimulation({ simulation: false, acompte: acompte("attendu") }), false);
  assert.equal(peutPayerEnSimulation({ simulation: true, acompte: acompte("paye") }), false);
  assert.equal(peutPayerEnSimulation({ simulation: true, acompte: null }), false);
});

test("remboursement à la main : la référence du transfert est obligatoire, 3 à 80 caractères, sans saut de ligne", () => {
  assert.deepEqual(validerReferenceRemboursement("  OM-123456 "), { ok: true, valeur: "OM-123456" });
  assert.deepEqual(validerReferenceRemboursement("a".repeat(80)), { ok: true, valeur: "a".repeat(80) });
  for (const mauvais of ["", "   ", "ab", "x".repeat(81), "OM\n123", "OM\t123"]) {
    const r = validerReferenceRemboursement(mauvais);
    assert.equal(r.ok, false, JSON.stringify(mauvais));
    assert.ok(!r.ok && r.erreur.length > 10);
  }
});
