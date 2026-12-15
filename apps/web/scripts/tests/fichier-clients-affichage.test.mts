import { test } from "node:test";
import assert from "node:assert/strict";
import { filtrerClients, libelleCompte, ouvrirTelephone } from "../../src/lib/reservation/fichier-clients";

const c = (nom: string, telephone: string) => ({ telephone, nom, visites: 0, absences: 0, aVenir: 0, derniereVenue: null, plats: [], note: null });
const liste = [c("Aminata Diallo", "+224620000001"), c("Élodie Camara", "+224621112233"), c("Boubacar", "+224666000444")];

test("recherche : sans texte, tout le fichier", () => {
  assert.equal(filtrerClients(liste, "").length, 3);
  assert.equal(filtrerClients(liste, "   ").length, 3);
});

test("recherche : par nom, sans tenir compte des majuscules ni des accents", () => {
  assert.deepEqual(filtrerClients(liste, "elodie").map((x) => x.nom), ["Élodie Camara"]);
  assert.deepEqual(filtrerClients(liste, "DIALLO").map((x) => x.nom), ["Aminata Diallo"]);
});

test("recherche : par numéro, avec ou sans indicatif, espaces et signes ignorés", () => {
  assert.deepEqual(filtrerClients(liste, "620 00 00 01").map((x) => x.nom), ["Aminata Diallo"]);
  assert.deepEqual(filtrerClients(liste, "+224 666").map((x) => x.nom), ["Boubacar"]);
  assert.equal(filtrerClients(liste, "999").length, 0);
});

test("libellés : singulier et pluriel (0 et 1 au singulier)", () => {
  assert.equal(libelleCompte(0, "visite"), "0 visite");
  assert.equal(libelleCompte(1, "visite"), "1 visite");
  assert.equal(libelleCompte(2, "visite"), "2 visites");
  assert.equal(libelleCompte(3, "absence"), "3 absences");
});

test("lien d'appel : numéro guinéen seulement, sinon rien", () => {
  assert.equal(ouvrirTelephone("+224620000001"), "tel:+224620000001");
  assert.equal(ouvrirTelephone("+224600000000"), null);
  assert.equal(ouvrirTelephone("abc"), null);
});
