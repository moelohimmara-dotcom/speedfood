import { Hono, type Context } from "hono";
import { lireBearer } from "@speedfood/shared/api/v1-regles";
import { ErreurMetier } from "@speedfood/shared/contracts/erreurs";
import { lirePeriodeStatistiques } from "@speedfood/shared/contracts/statistiques";
import { identifier, type Variables } from "../controles/chaine.ts";
import { repondre, reponseErreur } from "../http.ts";
import type { Deps } from "../types.ts";

/** Statistiques (`/api/v1/restaurant/statistiques?jours=7|30|90`) : aucune route ne prend un restaurant en paramètre ; la période est validée AVANT tout appel. */
export function routeStatistiques(deps: Pick<Deps, "verificateurs" | "restaurant" | "statistiques">) {
  const route = new Hono<{ Variables: Variables }>();
  const identite = identifier(deps.verificateurs.strict, "Connectez-vous avec votre compte restaurateur.");
  const contexte = async (c: Context<{ Variables: Variables }>) => {
    const jeton = lireBearer(c.req.header("authorization"));
    if (!jeton) throw new ErreurMetier("NON_AUTHENTIFIE", "Connectez-vous avec votre compte restaurateur.");
    return deps.restaurant.contexte(jeton, c.get("utilisateurId"));
  };

  route.get("/", identite, async (c) => {
    const ctx = await contexte(c);
    const jours = lirePeriodeStatistiques(c.req.query("jours"));
    if (jours === null) return reponseErreur(c, { code: "VALIDATION", message: "Période invalide : 7, 30 ou 90 jours." });
    const r = await deps.statistiques.lire(ctx, c.get("utilisateurId"), jours);
    if (!r.ok) return reponseErreur(c, r.erreur);
    return repondre(c, { ok: true, ...r.statistiques });
  });

  return route;
}
