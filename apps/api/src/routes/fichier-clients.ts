import { Hono, type Context } from "hono";
import { lireBearer } from "@speedfood/shared/api/v1-regles";
import { ErreurMetier } from "@speedfood/shared/contracts/erreurs";
import { lireCorpsNoteClient } from "@speedfood/shared/contracts/fichier-clients";
import { identifier, type Variables } from "../controles/chaine.ts";
import { lireCorpsJson, repondre, reponseErreur } from "../http.ts";
import type { Deps } from "../types.ts";

/** Fichier clients (`/api/v1/restaurant/fichier-clients`) : aucune route ne prend un restaurant en paramètre ; contrôles d'entrée faits AVANT le corps. */
export function routeFichierClients(deps: Pick<Deps, "verificateurs" | "restaurant" | "fichierClients">) {
  const route = new Hono<{ Variables: Variables }>();
  const identite = identifier(deps.verificateurs.strict, "Connectez-vous avec votre compte restaurateur.");
  const contexte = async (c: Context<{ Variables: Variables }>) => {
    const jeton = lireBearer(c.req.header("authorization"));
    if (!jeton) throw new ErreurMetier("NON_AUTHENTIFIE", "Connectez-vous avec votre compte restaurateur.");
    return deps.restaurant.contexte(jeton, c.get("utilisateurId"));
  };

  route.get("/", identite, async (c) => {
    const ctx = await contexte(c);
    const r = await deps.fichierClients.lire(ctx, c.get("utilisateurId"));
    if (!r.ok) return reponseErreur(c, r.erreur);
    return repondre(c, { ok: true, clients: r.clients });
  });

  route.put("/note", identite, async (c) => {
    const ctx = await contexte(c);
    const lu = await lireCorpsJson(c);
    if (!lu.ok) return lu.reponse;
    const corps = lireCorpsNoteClient(lu.corps);
    if (!corps.ok) return reponseErreur(c, { code: "VALIDATION", message: corps.message });
    const r = await deps.fichierClients.noter(ctx, c.get("utilisateurId"), corps.valeurs.telephone, corps.valeurs.note);
    if (!r.ok) return reponseErreur(c, r.erreur);
    return repondre(c, { ok: true });
  });

  return route;
}
