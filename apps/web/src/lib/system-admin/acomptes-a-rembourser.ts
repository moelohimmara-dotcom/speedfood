import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { creerClientAdmin } from "@/lib/db/admin";
import { verifierPermission } from "./contexte";

/**
 * Acomptes de réservation à rembourser à la main (lot 7b). Lecture réservée à `commande.support` ; la fonction SQL n'est ouverte qu'à la clé de service.
 * AUCUN nom ni téléphone ici : le contact d'un client ne se révèle que par une action journalisée (`revelerContactAcompteAction`).
 */
export interface AcompteARembourser {
  reservationId: string;
  reference: string;
  montantGnf: number;
  restaurantNom: string;
  creneau: string;
  motif: string | null;
  payeLe: string | null;
  /** Acompte de démonstration : aucun argent réel n'a été encaissé, il n'y a rien à rendre. */
  simulation: boolean;
  /** Réservation déjà anonymisée : le client n'est plus joignable par ce biais. */
  coordonneesEffacees: boolean;
}

type Objet = Record<string, unknown>;

export async function listerAcomptesARembourser(): Promise<AcompteARembourser[] | null> {
  await verifierPermission("commande.support");
  const { data, error } = await (creerClientAdmin() as unknown as SupabaseClient).rpc("fn_acomptes_a_rembourser");
  const r = data as Objet | null;
  if (error || !r || r.etat !== "ok" || !Array.isArray(r.acomptes)) return null;
  return (r.acomptes as Objet[]).map((a) => ({
    reservationId: String(a.reservation_id),
    reference: String(a.reference),
    montantGnf: Number(a.montant_gnf),
    restaurantNom: String(a.restaurant_nom),
    creneau: String(a.creneau),
    motif: a.motif === null || a.motif === undefined ? null : String(a.motif),
    payeLe: a.paye_le === null || a.paye_le === undefined ? null : String(a.paye_le),
    simulation: a.simulation === true,
    coordonneesEffacees: a.coordonnees_effacees === true,
  }));
}
