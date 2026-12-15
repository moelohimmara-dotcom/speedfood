import { Hono, type Context } from "hono";
import { lireBearer } from "@speedfood/shared/api/v1-regles";
import { ErreurMetier } from "@speedfood/shared/contracts/erreurs";
import { identifier, type Variables } from "../controles/chaine.ts";
import { repondre, reponseErreur } from "../http.ts";
import type { Deps } from "../types.ts";

/** Acomptes (`/api/v1/restaurant/acomptes`) : lecture seule, aucune route ne prend un restaurant en paramètre. */
export function routeAcomptes(deps: Pick<Deps, "verificateurs" | "restaurant" | "acomptes">) {
  const route = new Hono<{ Variables: Variables }>();
  const identite = identifier(deps.verificateurs.strict, "Connectez-vous avec votre compte restaurateur.");
  const contexte = async (c: Context<{ Variables: Variables }>) => {
    const jeton = lireBearer(c.req.header("authorization"));
    if (!jeton) throw new ErreurMetier("NON_AUTHENTIFIE", "Connectez-vous avec votre compte restaurateur.");
    return deps.restaurant.contexte(jeton, c.get("utilisateurId"));
  };

  route.get("/", identite, async (c) => {
    const ctx = await contexte(c);
    const r = await deps.acomptes.lire(ctx, c.get("utilisateurId"));
    if (!r.ok) return reponseErreur(c, r.erreur);
    return repondre(c, { ok: true, ...r.liste });
  });

  return route;
}
