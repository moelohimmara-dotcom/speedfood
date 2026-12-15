import { test } from "node:test";
import assert from "node:assert/strict";
import { construireSaisie, quartDHeure, resumerCarnet } from "../../src/lib/reservation/carnet";

const e = (id: string, creneau: string, nbPersonnes: number, statut = "confirmee") => ({ id, creneau, nbPersonnes, statut }) as never;
const plats = (...l: [string, number, string[]?][]) => ({ plats: l.map(([nom, quantite, options = []]) => ({ nom, quantite, options, prixUnitaireGnf: 1 })) }) as never;

test("carnet : groupé par heure ; les refusées et annulées ne comptent ni en couverts ni en plats", () => {
  const r = resumerCarnet(
    [e("a", "2026-11-12T19:00:00.000Z", 2), e("b", "2026-11-12T19:45:00.000Z", 3, "demandee"), e("c", "2026-11-12T12:15:00.000Z", 4), e("d", "2026-11-12T19:15:00.000Z", 6, "annulee_client")],
    new Map([["a", plats(["Riz", 2], ["Jus", 1])], ["b", plats(["Riz", 1], ["Riz", 1, ["Piment"]])], ["d", plats(["Riz", 9])]]),
  );
  assert.deepEqual(r.heures.map((h) => [h.heure, h.couverts, h.entrees.map((x) => x.id)]), [["12:00", 4, ["c"]], ["19:00", 5, ["a", "d", "b"]]]);
  assert.deepEqual(r.heures[1].plats, [{ libelle: "Riz", quantite: 3 }, { libelle: "Jus", quantite: 1 }, { libelle: "Riz (Piment)", quantite: 1 }]);
  assert.deepEqual(r.plats, r.heures[1].plats);
  assert.equal(r.couverts, 9);
});

test("formulaire : jour et heure deviennent un créneau ; le contrat refuse un appel sans numéro", () => {
  const champs = { origine: "passage", nom: "", telephone: "", nbPersonnes: "2", jour: "2026-11-12", heure: "19:15", note: "" };
  const p = construireSaisie(champs);
  assert.ok(p.ok);
  assert.equal(p.corps.creneau, "2026-11-12T19:15:00.000Z");
  assert.equal(construireSaisie({ ...champs, origine: "telephone" }).ok, false);
  assert.equal(construireSaisie({ ...champs, heure: "" }).ok, false);
});

test("heure proposée : le quart d'heure en cours", () => {
  assert.equal(quartDHeure(new Date("2026-11-12T19:29:59Z")), "19:15");
});
