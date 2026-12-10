import { Hono, type Context } from "hono";
import { ErreurMetier } from "@speedfood/shared/contracts/erreurs";
import { lireBearer } from "@speedfood/shared/api/v1-regles";
import { lireCorpsCreationOffre, lireIdsReservations } from "@speedfood/shared/contracts/offres-creneau";
import { identifier, limiterParCompte, type Variables } from "../controles/chaine.ts";
import { lireCorpsJson, repondre, reponseErreur } from "../http.ts";
import type { Deps } from "../types.ts";

const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IDS_INVALIDES = { code: "VALIDATION", message: "Liste de réservations invalide (200 identifiants au plus)." } as const;

/**
 * Offres sur créneau, côté CLIENT (lot 1b The Fork), montées AVANT `routeReservations` sur `/api/v1/reservations` (sinon `/offres` serait lu comme un identifiant de réservation).
 *  - `GET /restaurants/:restaurantId/offres?jour=` : PUBLIQUE comme la disponibilité (plafond par adresse d'abord, aucun jeton lu). Offres coupées : liste vide.
 *  - `GET /offres?ids=` : l'offre obtenue sur SES réservations (jeton strict, plafond par compte). Seules les réservations du compte qui ont une offre figurent.
 */
export function routeOffresClient(deps: Pick<Deps, "verificateurs" | "limiterClientApplication" | "limiterDisponibiliteReservation" | "offres">) {
  const route = new Hono<{ Variables: Variables }>();
  const garde = [identifier(deps.verificateurs.strict, "Connectez-vous pour gérer vos réservations."), limiterParCompte(deps.limiterClientApplication)] as const;

  route.get("/restaurants/:restaurantId/offres", async (c) => {
    await deps.limiterDisponibiliteReservation();
    const restaurantId = c.req.param("restaurantId");
    if (!REGEX_UUID.test(restaurantId)) return reponseErreur(c, { code: "VALIDATION", message: "Restaurant invalide." });
    const jour = c.req.query("jour");
    const r = await deps.offres.duJour(restaurantId.toLowerCase(), jour === undefined ? null : jour);
    if (!r.ok) return reponseErreur(c, r.erreur);
    return repondre(c, { ok: true, restaurantId: restaurantId.toLowerCase(), jour: r.jour, offres: r.offres });
  });

  route.get("/offres", ...garde, async (c) => {
    const ids = lireIdsReservations(c.req.query("ids"));
    if (ids === null) return reponseErreur(c, IDS_INVALIDES);
    const r = await deps.offres.deReservationsClient(c.get("utilisateurId"), ids);
    if (!r.ok) return reponseErreur(c, r.erreur);
    return repondre(c, { ok: true, offres: r.offres });
  });

  return route;
}

/**
 * Offres sur créneau, côté RESTAURATEUR (`/api/v1/restaurant/offres`). Même entrée que les réglages de réservation : jeton strict puis `deps.restaurant.contexte` (plafond, second facteur,
 * appartenance) AVANT le corps. Le restaurant vient de l'appartenance du compte ; une clé inconnue dans le corps le refuse.
 */
export function routeOffresRestaurant(deps: Pick<Deps, "verificateurs" | "restaurant" | "offres">) {
  const route = new Hono<{ Variables: Variables }>();
  const identite = identifier(deps.verificateurs.strict, "Connectez-vous avec votre compte restaurateur.");

  route.get("/", identite, async (c) => {
    const r = await deps.offres.lister(await contexte(deps, c));
    if (!r.ok) return reponseErreur(c, r.erreur);
    return repondre(c, { ok: true, offres: r.offres, remiseMin: r.remiseMin, remiseMax: r.remiseMax });
  });

  route.post("/", identite, async (c) => {
    const ctx = await contexte(deps, c);
    const lu = await lireCorpsJson(c);
    if (!lu.ok) return lu.reponse;
    const corps = lireCorpsCreationOffre(lu.corps);
    if (!corps.ok) return reponseErreur(c, { code: "VALIDATION", message: corps.message });
    const r = await deps.offres.creer(ctx, corps.valeurs);
    if (!r.ok) return reponseErreur(c, r.erreur);
    return repondre(c, { ok: true, offre: r.offre }, 201);
  });

  route.get("/reservations", identite, async (c) => {
    const ctx = await contexte(deps, c);
    const ids = lireIdsReservations(c.req.query("ids"));
    if (ids === null) return reponseErreur(c, IDS_INVALIDES);
    const r = await deps.offres.deReservationsRestaurant(ctx, ids);
    if (!r.ok) return reponseErreur(c, r.erreur);
    return repondre(c, { ok: true, offres: r.offres });
  });

  route.post("/:id/arreter", identite, async (c) => {
    const ctx = await contexte(deps, c);
    const id = c.req.param("id");
    if (!REGEX_UUID.test(id)) return reponseErreur(c, { code: "INTROUVABLE", message: "Offre introuvable." });
    const r = await deps.offres.arreter(ctx, id.toLowerCase());
    if (!r.ok) return reponseErreur(c, r.erreur);
    return repondre(c, { ok: true, offre: r.offre });
  });

  return route;
}

async function contexte(deps: Pick<Deps, "restaurant">, c: Context<{ Variables: Variables }>) {
  const jeton = lireBearer(c.req.header("authorization"));
  if (!jeton) throw new ErreurMetier("NON_AUTHENTIFIE", "Connectez-vous avec votre compte restaurateur.");
  return deps.restaurant.contexte(jeton, c.get("utilisateurId"));
}
