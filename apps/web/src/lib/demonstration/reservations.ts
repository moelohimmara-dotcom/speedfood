import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { creerClientAdmin } from "@/lib/db/admin";
import { notifierClientReservation } from "@/lib/push/reservation";

/**
 * Réservations des restaurants de démonstration : personne ne répond à leur place, la base confirme donc les demandes de plus d'une minute
 * (`fn_demo_entretenir_reservations`), et le client est prévenu comme pour un vrai restaurant. Renvoie le nombre de demandes confirmées.
 */
export async function entretenirReservationsDemonstration(): Promise<number> {
  const { data, error } = await (creerClientAdmin() as unknown as SupabaseClient).rpc("fn_demo_entretenir_reservations");
  if (error) throw new Error("entretien_demonstration_impossible");
  const confirmees = (data as { confirmees?: string[] } | null)?.confirmees ?? [];
  // Meilleur effort : une alerte manquée ne défait pas la confirmation.
  await Promise.allSettled(confirmees.map((id) => notifierClientReservation(id, "confirmee")));
  return confirmees.length;
}
