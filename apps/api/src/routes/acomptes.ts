import { Hono, type Context } from "hono";
import { lireBearer } from "@speedfood/shared/api/v1-regles";
import { ErreurMetier } from "@speedfood/shared/contracts/erreurs";
import { identifier, limiterParCompte, type Variables } from "../controles/chaine.ts";
import { repondre, reponseErreur } from "../http.ts";
import type { Deps } from "../types.ts";

const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Acompte de la réservation d'un CLIENT (`/api/v1/reservations/:id/acompte`) : lecture, et paiement SIMULÉ (restaurant de démonstration seulement, refusé par la base sinon).
 * Jeton porteur STRICT et plafond par compte, comme les autres routes de réservation du client ; le compte vient du jeton. Un identifiant mal formé répond comme une réservation inconnue.
 */
export function routeAcompteClient(deps: Pick<Deps, "verificateurs" | "limiterClientApplication" | "acompteClient">) {
  const route = new Hono<{ Variables: Variables }>();
  const garde = [identifier(deps.verificateurs.strict, "Connectez-vous pour gérer vos réservations."), limiterParCompte(deps.limiterClientApplication)] as const;
  const INTROUVABLE = { code: "INTROUVABLE", message: "Réservation introuvable." } as const;

  route.get("/:id/acompte", ...garde, async (c) => {
    const id = c.req.param("id");
    if (!REGEX_UUID.test(id)) return reponseErreur(c, INTROUVABLE);
    const r = await deps.acompteClient.lire(c.get("utilisateurId"), id.toLowerCase());
    if (!r.ok) return reponseErreur(c, r.erreur);
    return repondre(c, { ok: true, simulation: r.vue.simulation, acompte: r.vue.acompte });
  });

  route.post("/:id/acompte/payer-simulation", ...garde, async (c) => {
    const id = c.req.param("id");
    if (!REGEX_UUID.test(id)) return reponseErreur(c, INTROUVABLE);
    const r = await deps.acompteClient.payerSimulation(c.get("utilisateurId"), id.toLowerCase());
    if (!r.ok) return reponseErreur(c, r.erreur);
    return repondre(c, { ok: true });
  });

  return route;
}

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
