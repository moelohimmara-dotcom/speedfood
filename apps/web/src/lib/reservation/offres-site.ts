import "server-only";
import { fonctionnaliteAllumee } from "@/lib/fonctionnalites/lire";
import type { OffreDuJour } from "@/lib/contracts/offres-creneau";
import { lireOffresDeMesReservations, lireOffresDeReservationsRestaurant, lireOffresDuJour } from "./api-serveur";

/**
 * Offres sur créneau côté site (lot 1c The Fork). L'interrupteur `offres_creneau` (console, Mises à jour) est COUPÉ tant que la base ne dit pas le contraire : coupé, aucune offre n'est lue
 * ni affichée nulle part. L'API applique la même règle de son côté. Toute panne rend une liste vide : une offre manquante ne casse jamais une page.
 */

export function offresOuvertes(): Promise<boolean> {
  return fonctionnaliteAllumee("offres_creneau");
}

export async function offresDuJourSite(restaurantId: string, jour: string): Promise<OffreDuJour[]> {
  if (!(await offresOuvertes())) return [];
  const r = await lireOffresDuJour(restaurantId, jour);
  return r.ok ? r.donnees : [];
}

/** Libellé de l'offre de chaque réservation qui en a une (identifiant → libellé). Vide si les offres sont coupées ou en cas de panne. */
export async function libellesOffres(ids: string[], cote: "client" | "restaurant"): Promise<Map<string, string>> {
  if (ids.length === 0 || !(await offresOuvertes())) return new Map();
  const r = cote === "client" ? await lireOffresDeMesReservations(ids) : await lireOffresDeReservationsRestaurant(ids);
  return new Map(r.ok ? r.donnees.map((o) => [o.reservationId, o.offre]) : []);
}
