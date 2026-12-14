import { Hono } from "hono";
import { ErreurMetier } from "@speedfood/shared/contracts/erreurs";
import { lireBearer } from "@speedfood/shared/api/v1-regles";
import { lireIdsReservations } from "@speedfood/shared/contracts/offres-creneau";
import { lireCorpsCreationAvecPlats } from "@speedfood/shared/contracts/precommande";
import { projeterReservationClient } from "@speedfood/shared/contracts/reservation";
import { identifier, limiterParCompte, type Variables } from "../controles/chaine.ts";
import { lireCorpsJson, repondre, reponseErreur } from "../http.ts";
import type { Deps, Planifier } from "../types.ts";

const IDS_INVALIDES = { code: "VALIDATION", message: "Liste de réservations invalide (200 identifiants au plus)." } as const;

/**
 * Précommande côté CLIENT, montée AVANT `routeReservations` sur `/api/v1/reservations` (sinon `/plats` serait lu comme un identifiant).
 *  - `POST /avec-plats` : la demande de réservation ET ses plats. Mêmes gardes et mêmes refus que la demande sans plats (même service) ; prix relus en base.
 *  - `GET /plats?ids=` : les plats de SES réservations.
 */
export function routePrecommandeClient(deps: Pick<Deps, "verificateurs" | "limiterClientApplication" | "reservations" | "precommandes">) {
  const route = new Hono<{ Variables: Variables }>();
  const garde = [identifier(deps.verificateurs.strict, "Connectez-vous pour gérer vos réservations."), limiterParCompte(deps.limiterClientApplication)] as const;

  route.post("/avec-plats", ...garde, async (c) => {
    const lu = await lireCorpsJson(c);
    if (!lu.ok) return lu.reponse;
    const corps = lireCorpsCreationAvecPlats(lu.corps);
    if (!corps.ok) return reponseErreur(c, { code: "VALIDATION", message: corps.message });
    const apres: Planifier = (tache) => c.executionCtx.waitUntil(tache());
    const r = await deps.reservations.creer(c.get("utilisateurId"), corps.valeurs, apres, c.env);
    if (!r.ok) return reponseErreur(c, r.erreur);
    const reservation = projeterReservationClient(r.reservation);
    if (!reservation) throw new Error("RESERVATION_ILLISIBLE");
    return repondre(c, { ok: true, reservation, idempotent: r.idempotent === true }, r.idempotent ? 200 : 201);
  });

  route.get("/plats", ...garde, async (c) => {
    const ids = lireIdsReservations(c.req.query("ids"));
    if (ids === null) return reponseErreur(c, IDS_INVALIDES);
    const r = await deps.precommandes.deClient(c.get("utilisateurId"), ids);
    if (!r.ok) return reponseErreur(c, r.erreur);
    return repondre(c, { ok: true, precommandes: r.precommandes });
  });

  return route;
}

/** Précommande côté RESTAURATEUR (`/api/v1/restaurant/reservation-plats`) : le restaurant vient de l'appartenance du compte, après les mêmes contrôles que la liste des réservations. */
export function routePrecommandeRestaurant(deps: Pick<Deps, "verificateurs" | "restaurant" | "precommandes">) {
  const route = new Hono<{ Variables: Variables }>();
  route.get("/", identifier(deps.verificateurs.strict, "Connectez-vous avec votre compte restaurateur."), async (c) => {
    const jeton = lireBearer(c.req.header("authorization"));
    if (!jeton) throw new ErreurMetier("NON_AUTHENTIFIE", "Connectez-vous avec votre compte restaurateur.");
    const ctx = await deps.restaurant.contexte(jeton, c.get("utilisateurId"));
    const ids = lireIdsReservations(c.req.query("ids"));
    if (ids === null) return reponseErreur(c, IDS_INVALIDES);
    const r = await deps.precommandes.deRestaurant(ctx, ids);
    if (!r.ok) return reponseErreur(c, r.erreur);
    return repondre(c, { ok: true, precommandes: r.precommandes });
  });
  return route;
}
