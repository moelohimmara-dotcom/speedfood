import type { SupabaseClient } from "@supabase/supabase-js";
import { creerClientAdmin } from "@/lib/db/admin";
import type { Deps } from "../types.ts";
import { fournirAlerteReservationSite, fournirMessageReservationSite } from "../notifications/reservation-site.ts";
import { creerAccesReservationClient, creerAccesReservationRestaurant } from "./acces.ts";
import { creerServiceReservationClient } from "./client.ts";
import { creerServiceReservationRestaurant } from "./restaurateur.ts";
import { creerAccesOffres, creerServiceOffres } from "./offres.ts";
import { creerAccesPrecommandes, creerServicePrecommandes } from "./precommande.ts";
import { creerAccesCarnet, creerServiceCarnet } from "./carnet.ts";
import { creerAccesSalle, creerServiceSalle } from "./salle.ts";
import { creerAccesFichierClients, creerServiceFichierClients } from "./fichier-clients.ts";
import { creerAccesStatistiques, creerServiceStatistiques } from "./statistiques.ts";
import { creerAccesAcomptes, creerServiceAcomptes } from "./acomptes.ts";
import { creerAccesAcompteClient, creerServiceAcompteClient } from "./acompte-client.ts";

const accesOffres = creerAccesOffres({ admin: () => creerClientAdmin() as unknown as SupabaseClient });

/**
 * Câblage de PRODUCTION de la réservation de table (lot M3).
 *
 * Côté CLIENT : le client du SERVEUR (clé de service, lue à l'appel et jamais ici), parce que la table n'a ni INSERT ni UPDATE pour un compte et que l'annulation par le client est réservée au serveur par
 * la base. Précédent : la création de commande. Garde-fou : chaque requête de `acces.ts` pose elle-même le filtre `client_user_id` (le compte du jeton) ; le plafond par compte est posé par la route.
 *
 * Côté RESTAURATEUR : aucun client ici. Chaque appel reçoit le client lié au JETON du membre (`ctx.supabase`, RLS appliquée) et le restaurant de l'appartenance du compte (`restaurant.contexte`).
 *
 * L'horloge est celle du Worker. La migration 20261127090000 doit être appliquée en base avant que ces routes ne répondent autre chose qu'une erreur : tant qu'elle ne l'est pas, les lectures échouent
 * proprement (réponse 500 générique, aucun détail).
 */
export const serviceReservations: Deps["reservations"] = creerServiceReservationClient({
  maintenant: () => new Date(),
  ...creerAccesReservationClient({ client: () => creerClientAdmin() as unknown as SupabaseClient }),
  // Lot M4c : l'alerte du restaurant est envoyée PAR LE SITE (secrets FCM sur le site seulement), par la liaison SITE_JETONS lue dans l'environnement de la requête, à l'appel. Absente : silence.
  alerterNouvelleDemande: (restaurantId, environnement) => fournirAlerteReservationSite(() => environnement)(restaurantId),
  // Lot 1b : une offre n'est acceptée que si l'interrupteur est allumé.
  offresOuvertes: accesOffres.ouvertes,
});

/** Lot 1b The Fork : offres sur créneau (clé de service ; le restaurant vient toujours du contexte du membre). */
export const serviceOffres: Deps["offres"] = creerServiceOffres({ maintenant: () => new Date(), ...accesOffres });

/** Lot 2 : plats précommandés (clé de service ; chaque requête filtre sur le compte ou le restaurant). */
export const servicePrecommandes: Deps["precommandes"] = creerServicePrecommandes(creerAccesPrecommandes({ admin: () => creerClientAdmin() as unknown as SupabaseClient }));

export const serviceReservationsRestaurant: Deps["reservationsRestaurant"] = creerServiceReservationRestaurant({
  maintenant: () => new Date(),
  ...creerAccesReservationRestaurant(),
  // Lot M4c : le message au client part par le même chemin ; le site relit lui-même le compte du client (l'API ne le connaît pas).
  prevenirClient: (reservationId, statut, environnement) => fournirMessageReservationSite(() => environnement)(reservationId, statut),
});
export const serviceCarnet: Deps["carnet"] = creerServiceCarnet({
  maintenant: () => new Date(),
  ...creerAccesCarnet({ admin: () => creerClientAdmin() as unknown as SupabaseClient }),
});
export const serviceSalle: Deps["salle"] = creerServiceSalle({
  maintenant: () => new Date(),
  ...creerAccesSalle({ admin: () => creerClientAdmin() as unknown as SupabaseClient }),
});
export const serviceFichierClients: Deps["fichierClients"] = creerServiceFichierClients(creerAccesFichierClients({ admin: () => creerClientAdmin() as unknown as SupabaseClient }));
export const serviceStatistiques: Deps["statistiques"] = creerServiceStatistiques(creerAccesStatistiques({ admin: () => creerClientAdmin() as unknown as SupabaseClient }));
const adminAcomptes = () => creerClientAdmin() as unknown as SupabaseClient;
export const serviceAcomptes: Deps["acomptes"] = creerServiceAcomptes(creerAccesAcomptes({ admin: adminAcomptes }));
export const serviceAcompteClient: Deps["acompteClient"] = creerServiceAcompteClient(creerAccesAcompteClient({ admin: adminAcomptes }));
