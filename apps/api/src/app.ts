import { Hono } from "hono";
import { ErreurMetier } from "@speedfood/shared/contracts/erreurs";
import { entetesCourants } from "./cales/next-headers.ts";
import { repondre, reponseErreur } from "./http.ts";
import { enteteRelaisDeConfiance } from "./identite/relais.ts";
import { routeAppareils } from "./routes/appareils.ts";
import { routeAide } from "./routes/aide.ts";
import { routeCatalogue } from "./routes/catalogue.ts";
import { routePreferences } from "./routes/preferences.ts";
import { routeClient } from "./routes/client.ts";
import { routeCommandes } from "./routes/commandes.ts";
import { routeEstimation } from "./routes/estimation.ts";
import { routeFournisseurs } from "./routes/fournisseurs.ts";
import { routeRestaurant } from "./routes/restaurant.ts";
import { routeOffresClient, routeOffresRestaurant } from "./routes/offres.ts";
import { routePrecommandeClient, routePrecommandeRestaurant } from "./routes/precommande.ts";
import { routeCarnet } from "./routes/carnet.ts";
import { routeSalle } from "./routes/salle.ts";
import { routeFichierClients } from "./routes/fichier-clients.ts";
import { routeStatistiques } from "./routes/statistiques.ts";
import { routeAcompteClient, routeAcomptes } from "./routes/acomptes.ts";
import { routeReservationDuree, routeReservationReglage, routeReservations, routeReservationsRestaurant } from "./routes/reservation.ts";
import { routeMesures } from "./routes/mesures.ts";
import { routeMoi } from "./routes/moi.ts";
import { routeLivreur } from "./routes/livreur.ts";
import { routeSuivi } from "./routes/suivi.ts";
import { routeTuiles } from "./routes/tuiles.ts";
import { routeVersion } from "./routes/version.ts";
import type { Deps } from "./types.ts";

export { reponseErreur };

const SANS_CACHE = { "Cache-Control": "no-store" };

/** En-têtes de sécurité de TOUTES les réponses de l'API (le site les pose déjà) : HTTPS imposé et pas de devinette du type de contenu. */
const ENTETES_SECURITE: Record<string, string> = { "Strict-Transport-Security": "max-age=31536000; includeSubDomains", "X-Content-Type-Options": "nosniff" };

export function creerApp(deps: Deps) {
  const app = new Hono();
  app.use("*", async (c, suivant) => {
    await suivant();
    for (const [nom, valeur] of Object.entries(ENTETES_SECURITE)) c.res.headers.set(nom, valeur);
  });
  // Ces lectures portent une identité explicite, sans cookie. Aucun CORS d'écriture.
  for (const chemin of ['/api/v1/moi', '/api/v1/client/espace', '/api/v1/commandes']) {
    app.use(chemin, async (c, suivant) => {
      c.header('Access-Control-Allow-Origin', '*');
      if (c.req.method === 'OPTIONS') return c.body(null, 204, { 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization', 'Cache-Control': 'no-store' });
      await suivant();
    });
  }
  // POST /suivi est une lecture : la clé reste dans le corps, jamais dans l'URL.
  // Le chemin exact exclut annuler/proposition et toutes les écritures voisines.
  app.use('/api/v1/suivi',async(c,suivant)=>{
    if(c.req.method==='OPTIONS')return c.body(null,204,{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Cache-Control':'no-store'});
    if(c.req.method==='POST')c.header('Access-Control-Allow-Origin','*');
    await suivant();
  });
  app.get('/api/v1/connexion/configuration', c => {
    c.header('Access-Control-Allow-Origin', '*');
    const configuration = deps.configurationConnexion();
    return configuration ? repondre(c, { ok: true, ...configuration }) : repondre(c, { ok: false, erreur: { code: 'ERREUR_SERVEUR', message: 'La connexion est momentanément indisponible.' } }, 503);
  });

  // Premier maillon : les en-têtes de la requête sont disponibles, partout et sans paramètre, pour le code du site qui appelle `headers()`.
  app.use("*", async (c, suivant) => {
    const entetes = await enteteRelaisDeConfiance(c.req.raw.headers, deps.secretRelais());
    return entetesCourants.run(entetes, suivant);
  });

  app.get("/sante", (c) => c.json({ ok: true }, 200, SANS_CACHE));
  app.route("/api/v1/version", routeVersion(deps));
  // Fond de carte de l'appli (tuiles relayées, clé du fournisseur côté serveur) : images publiques, bornées à la Guinée, sans CORS.
  app.route("/api/v1/tuiles", routeTuiles(deps));
  app.route("/api/v1/aide", routeAide(deps));
  // Lot 3 de la recherche : compteurs anonymes de l'appli. Natif seulement, AUCUN CORS.
  app.route("/api/v1/mesures", routeMesures(deps));
  app.route("/api/v1/catalogue", routeCatalogue(deps));
  app.route("/api/v1/connexion/fournisseurs", routeFournisseurs(deps));
  app.route("/api/v1/moi", routeMoi(deps));
  app.route("/api/v1/preferences", routePreferences(deps));
  app.route("/api/v1/livreur", routeLivreur(deps));
  app.route("/api/v1/client", routeClient(deps));
  app.route("/api/v1/livraison/estimation", routeEstimation(deps));
  app.route("/api/v1/suivi", routeSuivi(deps));
  app.route("/api/v1/commandes", routeCommandes(deps));
  // Appareils des notifications (lot E1) : natif seulement, AUCUN en-tête CORS.
  app.route("/api/v1/appareils", routeAppareils(deps));
  // Espace restaurateur : natif seulement, donc AUCUN en-tête CORS (ni lecture ni écriture).
  app.route("/api/v1/restaurant", routeRestaurant(deps));
  // Réservation de table (lot M3) : natif seulement, AUCUN CORS. Côté client (plafond par compte) puis côté restaurateur (liste du jour, décisions, réglages).
  // Lot 1b The Fork : les routes d'offres passent AVANT celles des réservations (`/reservations/offres` n'est pas un identifiant de réservation).
  app.route("/api/v1/reservations", routeOffresClient(deps));
  app.route("/api/v1/reservations", routePrecommandeClient(deps));
  app.route("/api/v1/reservations", routeAcompteClient(deps));
  app.route("/api/v1/restaurant/reservation-plats", routePrecommandeRestaurant(deps));
  app.route("/api/v1/restaurant/carnet", routeCarnet(deps));
  app.route("/api/v1/restaurant/plan-salle", routeSalle(deps));
  app.route("/api/v1/restaurant/fichier-clients", routeFichierClients(deps));
  app.route("/api/v1/restaurant/statistiques", routeStatistiques(deps));
  app.route("/api/v1/restaurant/acomptes", routeAcomptes(deps));
  app.route("/api/v1/reservations", routeReservations(deps));
  app.route("/api/v1/restaurant/offres", routeOffresRestaurant(deps));
  app.route("/api/v1/restaurant/reservations", routeReservationsRestaurant(deps));
  app.route("/api/v1/restaurant/reservation-reglage", routeReservationReglage(deps));
  app.route("/api/v1/restaurant/reservation-duree", routeReservationDuree(deps));

  app.notFound((c) => reponseErreur(c, { code: "INTROUVABLE", message: "Route inconnue." }));
  app.onError((erreur, c) => {
    if (erreur instanceof ErreurMetier) return reponseErreur(c, erreur.toApi());
    console.error("api_erreur_non_geree", erreur instanceof Error ? erreur.name : "inconnue");
    return reponseErreur(c, { code: "ERREUR_SERVEUR", message: "Réessayez dans un instant." });
  });

  return app;
}
