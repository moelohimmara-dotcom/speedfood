import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build, type Plugin } from "esbuild";

/** Le serveur refuse toute commande chez un restaurant de démonstration, même publié et ouvert : aucun repas n'y est préparé. */
const racineApi = fileURLToPath(new URL("..", import.meta.url));
const CALCULS = join(racineApi, "..", "web", "src", "lib", "commande", "calculs.ts");

const sansServeur: Plugin = {
  name: "sans-server-only",
  setup(b) {
    b.onResolve({ filter: /^server-only$/ }, () => ({ path: "server-only", namespace: "faux" }));
    b.onLoad({ filter: /.*/, namespace: "faux" }, () => ({ contents: "export {};", loader: "js" }));
  },
};

let verifier: (db: unknown, id: string) => Promise<{ nom: string }>;
let dossier: string;
before(async () => {
  dossier = mkdtempSync(join(tmpdir(), "speedfood-demonstration-"));
  const sortie = join(dossier, "calculs.mjs");
  await build({ entryPoints: [CALCULS], outfile: sortie, bundle: true, format: "esm", platform: "node", target: "es2022", tsconfig: join(racineApi, "tsconfig.json"), plugins: [sansServeur], logLevel: "error" });
  ({ verifierRestaurantCommandable: verifier } = await import(pathToFileURL(sortie).href));
});
after(() => { rmSync(dossier, { recursive: true, force: true }); });

function base(donnees_demo: boolean) {
  const ligne = { id: "r1", nom: "Chez Essai", publie: true, ouvert: true, accepte_commandes: true, suspendu_le: null, donnees_demo };
  const requete = { select: () => requete, eq: () => requete, maybeSingle: async () => ({ data: ligne, error: null }) };
  return { from: () => requete };
}

test("une commande chez un restaurant de démonstration est refusée", async () => {
  await assert.rejects(verifier(base(true), "r1"), /démonstration/);
});

test("un vrai restaurant ouvert reste commandable", async () => {
  assert.deepEqual(await verifier(base(false), "r1"), { nom: "Chez Essai" });
});

test("les chiffres de l'accueil ne comptent aucun restaurant ni plat de démonstration", async () => {
  const filtres: string[] = [];
  (globalThis as unknown as { __filtres: string[] }).__filtres = filtres;
  const fauxClient: Plugin = {
    name: "faux-client-public",
    setup(b) {
      b.onResolve({ filter: /^@\/lib\/db\/public$/ }, () => ({ path: "public", namespace: "faux-public" }));
      b.onLoad({ filter: /.*/, namespace: "faux-public" }, () => ({
        loader: "js",
        contents: `export function creerClientPublic() { return { from(table) {
          const q = { select() { return q; }, is() { return q; }, gte() { return q; }, eq(k, v) { globalThis.__filtres.push(table + "." + k + "=" + v); return q; },
            then(suite) { return Promise.resolve({ count: 0, error: null }).then(suite); } };
          return q; } }; }`,
      }));
    },
  };
  const sortie = join(dossier, "chiffres.mjs");
  await build({ entryPoints: [join(racineApi, "..", "web", "src", "lib", "decouverte", "chiffres.ts")], outfile: sortie, bundle: true, format: "esm", platform: "node", target: "es2022", tsconfig: join(racineApi, "tsconfig.json"), plugins: [sansServeur, fauxClient], logLevel: "error" });
  const { lireChiffresEnDirect } = await import(pathToFileURL(sortie).href);
  await lireChiffresEnDirect();
  assert.ok(filtres.includes("restaurants.donnees_demo=false"), "restaurants ouverts : démonstration comptée");
  assert.ok(filtres.includes("menu_items.restaurants.donnees_demo=false"), "plats confirmés : démonstration comptée");
});