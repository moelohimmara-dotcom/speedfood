import "server-only";
import { creerClientAdmin } from "@/lib/db/admin";
import { lireJourReservation } from "@/lib/contracts/reservation";

const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Couverts libres par créneau d'un jour (heure de Conakry = UTC), lus par le SERVEUR (la fonction SQL est réservée au rôle de service). Clés « HH:MM ».
 * Objet vide si le restaurant n'a pas fixé de capacité, n'accepte pas les réservations ou si la lecture échoue : l'écran n'affiche alors rien de plus, jamais une erreur.
 */
export async function lirePlacesLibres(restaurantId: string, jour: string): Promise<Record<string, number>> {
  const jourValide = lireJourReservation(jour);
  if (!REGEX_UUID.test(restaurantId) || jourValide === null) return {};
  try {
    // Fonction ajoutée après la dernière génération des types de la base.
    const admin = creerClientAdmin() as unknown as { rpc: (nom: string, args: Record<string, string>) => Promise<{ data: { creneau: string; libres: number }[] | null; error: unknown }> };
    const { data, error } = await admin.rpc("fn_places_libres", { p_restaurant_id: restaurantId.toLowerCase(), p_jour: jourValide });
    if (error || !data) return {};
    const places: Record<string, number> = {};
    for (const l of data) places[new Date(l.creneau).toISOString().slice(11, 16)] = l.libres;
    return places;
  } catch {
    return {};
  }
}
