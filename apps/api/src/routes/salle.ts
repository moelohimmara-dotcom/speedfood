import { Hono, type Context } from "hono";
import { lireBearer } from "@speedfood/shared/api/v1-regles";
import { ErreurMetier } from "@speedfood/shared/contracts/erreurs";
import { lireCorpsAffectation, lireCorpsModificationTable, lireCorpsTable } from "@speedfood/shared/contracts/salle";
import { identifier, type Variables } from "../controles/chaine.ts";
import { lireCorpsJson, repondre, reponseErreur } from "../http.ts";
import type { Deps } from "../types.ts";

const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INTROUVABLE = { code: "INTROUVABLE", message: "Introuvable." } as const;

/** Plan de salle (`/api/v1/restaurant/plan-salle`) : mêmes contrôles d'entrée que la liste des réservations, faits AVANT le corps. */
export function routeSalle(deps: Pick<Deps, "verificateurs" | "restaurant" | "salle">) {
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
    const r = await deps.salle.lire(ctx, jour === undefined ? null : jour);
    if (!r.ok) return reponseErreur(c, r.erreur);
    return repondre(c, { ok: true, jour: r.jour, tables: r.tables, affectations: r.affectations });
  });

  route.post("/tables", identite, async (c) => {
    const ctx = await contexte(c);
    const lu = await lireCorpsJson(c);
    if (!lu.ok) return lu.reponse;
    const corps = lireCorpsTable(lu.corps);
    if (!corps.ok) return reponseErreur(c, { code: "VALIDATION", message: corps.message });
    const r = await deps.salle.creerTable(ctx, corps.valeurs);
    if (!r.ok) return reponseErreur(c, r.erreur);
    return repondre(c, { ok: true }, 201);
  });

  route.put("/tables/:id", identite, async (c) => {
    const ctx = await contexte(c);
    const id = c.req.param("id");
    const lu = await lireCorpsJson(c);
    if (!lu.ok) return lu.reponse;
    const corps = lireCorpsModificationTable(lu.corps);
    if (!corps.ok) return reponseErreur(c, { code: "VALIDATION", message: corps.message });
    if (!REGEX_UUID.test(id)) return reponseErreur(c, INTROUVABLE);
    const r = await deps.salle.modifierTable(ctx, id.toLowerCase(), corps.valeurs);
    if (!r.ok) return reponseErreur(c, r.erreur);
    return repondre(c, { ok: true });
  });

  route.put("/reservations/:id", identite, async (c) => {
    const ctx = await contexte(c);
    const id = c.req.param("id");
    const lu = await lireCorpsJson(c);
    if (!lu.ok) return lu.reponse;
    const corps = lireCorpsAffectation(lu.corps);
    if (!corps.ok) return reponseErreur(c, { code: "VALIDATION", message: corps.message });
    if (!REGEX_UUID.test(id)) return reponseErreur(c, INTROUVABLE);
    const r = await deps.salle.affecter(ctx, c.get("utilisateurId"), id.toLowerCase(), corps.valeurs.tableIds);
    if (!r.ok) return reponseErreur(c, r.erreur);
    return repondre(c, { ok: true });
  });

  return route;
}
