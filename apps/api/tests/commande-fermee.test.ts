import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

/** Commande en ligne coupée (SF-PIVOT-003, lot 1) : l'estimation de livraison et l'activation d'un livreur sont refusées par le serveur. */
async function charger(chemin: string, faux: Record<string, string>): Promise<Record<string, (...a: unknown[]) => Promise<unknown>>> {
  const resultat = await build({
    entryPoints: [fileURLToPath(new URL(`../../web/src/${chemin}`, import.meta.url))],
    write: false, bundle: true, format: "esm", platform: "node",
    tsconfig: fileURLToPath(new URL("../tsconfig.json", import.meta.url)), logLevel: "silent",
    plugins: [{ name: "faux", setup(b) {
      b.onResolve({ filter: /.*/ }, (a) => (a.path in faux ? { path: a.path, namespace: "faux" } : undefined));
      b.onLoad({ filter: /.*/, namespace: "faux" }, (a) => ({ contents: faux[a.path], loader: "js" }));
    } }],
  });
  return import(`data:text/javascript;base64,${Buffer.from(resultat.outputFiles[0].contents).toString("base64")}`);
}

const interrupteur = (allumee: boolean) => `export async function fonctionnaliteAllumee(cle) { return cle === "commande_en_ligne" && ${allumee}; }`;
const interdit = (noms: string[]) => noms.map((n) => `export async function ${n}() { throw new Error("appel interdit : ${n}"); }`).join("\n");

test("estimation de livraison : refusée quand la commande en ligne est coupée, sans lire la base", async () => {
  const m = await charger("lib/livraison/estimation-service.ts", {
    "server-only": "export {};",
    "@/lib/fonctionnalites/lire": interrupteur(false),
    "@/lib/securite/limitation-debit": interdit(["limiterEstimationLivraison"]),
    "./lecture": interdit(["estimerLivraison"]),
  });
  const r = await m.estimerPourClient("00000000-0000-4000-8000-000000000001", null, 1000) as { statut: string; message: string };
  assert.equal(r.statut, "erreur");
  assert.match(r.message, /n'est plus proposée/);
});

test("activation d'un livreur : refusée quand la commande en ligne est coupée", async () => {
  const m = await charger("lib/livraison/actions-activation.ts", {
    "next/navigation": interdit(["redirect"]),
    "@/lib/db/server": interdit(["creerClientServeur"]),
    "./livreurs-service": interdit(["activerCompte"]),
    "@/lib/fonctionnalites/lire": interrupteur(false),
  });
  const r = await m.activerCompteLivreurAction({}, new FormData()) as { erreur?: string };
  assert.match(r.erreur ?? "", /n'est plus proposée/);
});
