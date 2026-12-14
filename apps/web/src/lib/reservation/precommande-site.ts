import "server-only";
import { creerClientPublic } from "@/lib/db/public";
import { obtenirParametresApplication } from "@/lib/parametres/lire";
import type { Precommande } from "@/lib/contracts/precommande";
import { lirePrecommandes } from "./api-serveur";
import { platsPrecommandables, type PlatCarte } from "./precommande-carte";

/** Plats qu'un client peut précommander (lecture publique de la carte). En panne : liste vide, la réservation de table reste possible. */
export async function lireCartePrecommande(restaurantId: string): Promise<PlatCarte[]> {
  const supabase = creerClientPublic();
  const { data: plats } = await supabase.from("menu_items").select("id, nom, prix, prix_promo, disponible, prix_confirme_le").eq("restaurant_id", restaurantId).is("archive_le", null).order("nom").limit(300);
  if (!plats?.length) return [];
  const [{ data: options }, { prixFraicheurJours }] = await Promise.all([
    supabase.from("menu_item_options").select("id, menu_item_id, nom, prix").in("menu_item_id", plats.map((p) => p.id)).eq("disponible", true).order("nom").limit(1000),
    obtenirParametresApplication(),
  ]);
  return platsPrecommandables(plats, options ?? [], new Date(), prixFraicheurJours);
}

/** Précommandes des réservations listées. `null` : lecture impossible (à DIRE à l'écran, jamais à faire passer pour « aucun plat »). */
export async function precommandesDe(ids: string[], cote: "client" | "restaurant"): Promise<Map<string, Precommande> | null> {
  const r = await lirePrecommandes(ids, cote);
  return r.ok ? new Map(r.donnees.map((p) => [p.reservationId, p])) : null;
}
