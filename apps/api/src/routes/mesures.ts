import { Hono } from "hono";
import { RUBRIQUES_EXPLOREES, validerLot } from "@speedfood/shared/menu/apprentissage";
import type { Deps } from "../types.ts";

const SANS_CACHE = { "Cache-Control": "no-store" };
/** Un lot de 40 lignes tient largement en 4 Ko ; au-delà, refus sans lecture. */
const TAILLE_MAX = 4096;

/**
 * Mesure ANONYME de l'appli (lot 3 de la recherche, porté le 01/12/2026) : mêmes compteurs que le site (rubrique, bras, affiché ou touché).
 * Aucun jeton, aucun identifiant d'appareil, rien de gardé sur la personne (l'adresse ne sert qu'au limiteur de débit, en mémoire).
 * Natif seulement : AUCUN en-tête CORS. `GET /stats` sert à l'appli les compteurs des rubriques explorées (ordre de Thompson).
 */
export function routeMesures(deps: Pick<Deps, "mesures">) {
  const route = new Hono();
  route.post("/", async (c) => {
    const texte = await c.req.text();
    if (texte.length > TAILLE_MAX) return c.body(null, 413, SANS_CACHE);
    let corps: unknown;
    try {
      corps = JSON.parse(texte);
    } catch {
      return c.body(null, 400, SANS_CACHE);
    }
    const lignes = validerLot(corps);
    if (!lignes) return c.body(null, 400, SANS_CACHE);
    await deps.mesures.limiter();
    await deps.mesures.noter(lignes);
    return c.body(null, 204, SANS_CACHE);
  });
  route.get("/stats", async (c) => {
    const rubriques: Record<string, Record<string, { affiches: number; touches: number }>> = {};
    const lues = await Promise.all(RUBRIQUES_EXPLOREES.map((r) => deps.mesures.stats(r)));
    RUBRIQUES_EXPLOREES.forEach((r, i) => { rubriques[r] = Object.fromEntries(lues[i]); });
    return c.json({ ok: true, rubriques }, 200, { "Cache-Control": "public, max-age=600" });
  });
  return route;
}
