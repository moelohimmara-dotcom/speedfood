import { Hono, type Context } from "hono";
import { lireBearer } from "@speedfood/shared/api/v1-regles";
import { lireCorpsSaisieCarnet, projeterEntreeCarnet } from "@speedfood/shared/contracts/carnet";
import { ErreurMetier } from "@speedfood/shared/contracts/erreurs";
import { identifier, type Variables } from "../controles/chaine.ts";
import { lireCorpsJson, repondre, reponseErreur } from "../http.ts";
import type { Deps } from "../types.ts";

/** Carnet du jour (`/api/v1/restaurant/carnet`) : mêmes contrôles que la liste des réservations, faits AVANT le corps. */
export function routeCarnet(deps: Pick<Deps, "verificateurs" | "restaurant" | "carnet">) {
  const route = new Hono<{ Variables: Variables }>();
  const identite = identifier(deps.verificateurs.strict, "Connectez-vous avec votre compte restaurateur.");
  const contexte = async (c: Context<{ Variables: Variables }>) => {
    const jeton = lireBearer(c.req.header("authorization"));
    if (!jeton) throw new ErreurMetier("NON_AUTHENTIFIE", "Connectez-vous avec votre compte restaurateur.");
    return deps.restaurant.contexte(jeton, c.get("utilisateurId"));
  };

  route.get("/", identite, async (c) => {
    const ctx = await contexte(c);
    const jour = c.req.query("jour");
    const r = await deps.carnet.lire(ctx, jour === undefined ? null : jour);
    if (!r.ok) return reponseErreur(c, r.erreur);
    const entrees = r.entrees.map((e) => {
      const propre = projeterEntreeCarnet(e);
      if (!propre) throw new Error("CARNET_ILLISIBLE");
      return propre;
    });
    return repondre(c, { ok: true, jour: r.jour, entrees });
  });

  route.post("/", identite, async (c) => {
    const ctx = await contexte(c);
    const lu = await lireCorpsJson(c);
    if (!lu.ok) return lu.reponse;
    const corps = lireCorpsSaisieCarnet(lu.corps);
    if (!corps.ok) return reponseErreur(c, { code: "VALIDATION", message: corps.message });
    const r = await deps.carnet.saisir(ctx, c.get("utilisateurId"), corps.valeurs);
    if (!r.ok) return reponseErreur(c, r.erreur);
    return repondre(c, { ok: true }, 201);
  });

  return route;
}
