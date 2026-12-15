import { test } from "node:test";
import assert from "node:assert/strict";
import { expirerAcomptes, secretEntretienValide } from "../../src/lib/reservation/acomptes-entretien";

test("expiration : renvoie le nombre de réservations libérées", async () => {
  const appels: string[] = [];
  const n = await expirerAcomptes({ rpc: async (nom: string) => { appels.push(nom); return { data: 3, error: null }; } });
  assert.equal(n, 3);
  assert.deepEqual(appels, ["fn_acomptes_expirer"]);
});

test("expiration : une panne de la base est une erreur, jamais un zéro silencieux", async () => {
  await assert.rejects(() => expirerAcomptes({ rpc: async () => ({ data: null, error: { message: "boom" } }) }));
  await assert.rejects(() => expirerAcomptes({ rpc: async () => ({ data: "x", error: null }) }));
});

test("secret d'entretien : trop court, absent ou différent = refusé", () => {
  const bon = "0123456789abcdef0123";
  assert.equal(secretEntretienValide(bon, bon), true);
  assert.equal(secretEntretienValide(null, bon), false);
  assert.equal(secretEntretienValide("autre-secret-assez-long", bon), false);
  assert.equal(secretEntretienValide(bon, "court"), false);
  assert.equal(secretEntretienValide(bon, ""), false);
});
