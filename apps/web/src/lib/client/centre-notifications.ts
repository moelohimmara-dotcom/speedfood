import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { creerClientAdmin } from "@/lib/db/admin";
import { estTypeCentre, type NotificationLue } from "./centre-notifications-regles";
import { identifiantCommande } from "./espace";

/**
 * Centre de notifications (lot C5b) : les 50 dernières notifications du compte de la SESSION (l'appelant passe `user.id` de la session,
 * jamais une valeur venue du navigateur). Clé de service, filtrée sur ce compte. Lecture TOLÉRANTE : avant la migration 20261205200000,
 * `vue_le` et `reservation_id` manquent, on relit alors les seules commandes, sans « Nouveau ». Toute panne donne une liste vide.
 */
export const NOTIFICATIONS_AFFICHEES = 50;

type Resto = { nom: string } | { nom: string }[] | null;
type Ligne = {
  id: number;
  type: string;
  cree_le: string;
  vue_le?: string | null;
  orders?: { id: string; reference: string; numero_court?: number | null; mode: string; restaurants: Resto } | { id: string; reference: string; numero_court?: number | null; mode: string; restaurants: Resto }[] | null;
  reservations_table?: { id: string; creneau: string; nb_personnes: number; restaurants: Resto } | { id: string; creneau: string; nb_personnes: number; restaurants: Resto }[] | null;
};
const un = <T>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

export async function lireMesNotifications(utilisateurId: string): Promise<{ notifications: NotificationLue[]; centreComplet: boolean }> {
  const db = creerClientAdmin() as unknown as SupabaseClient;
  const lire = (colonnes: string) =>
    db.from("client_notifications").select(colonnes).eq("utilisateur_id", utilisateurId).order("cree_le", { ascending: false }).limit(NOTIFICATIONS_AFFICHEES);
  let centreComplet = true;
  let lu = await lire("id, type, cree_le, vue_le, orders(id, reference, numero_court, mode, restaurants(nom)), reservations_table(id, creneau, nb_personnes, restaurants(nom))").then((r) => r, () => ({ data: null, error: true }));
  if (lu.error) {
    centreComplet = false;
    lu = await lire("id, type, cree_le, orders(id, reference, mode, restaurants(nom))").then((r) => r, () => ({ data: null, error: true }));
    if (lu.error) return { notifications: [], centreComplet };
  }
  const notifications: NotificationLue[] = [];
  for (const l of (lu.data ?? []) as unknown as Ligne[]) {
    if (!estTypeCentre(l.type)) continue;
    const commande = un(l.orders);
    const reservation = un(l.reservations_table);
    const etab = un(commande?.restaurants ?? reservation?.restaurants ?? null)?.nom ?? "";
    notifications.push({
      id: l.id,
      type: l.type,
      creeLe: l.cree_le,
      nouvelle: centreComplet && !l.vue_le,
      etablissement: etab,
      ...(commande ? { commande: { id: commande.id, identifiant: identifiantCommande(commande.numero_court, commande.reference), mode: commande.mode } } : {}),
      ...(reservation ? { reservation: { id: reservation.id, creneau: reservation.creneau, personnes: reservation.nb_personnes } } : {}),
    });
  }
  return { notifications, centreComplet };
}

/**
 * Marque vues, pour ce compte seulement (après l'envoi de la page), les notifications affichées et celles plus anciennes que la dernière
 * affichée (au-delà des 50, jamais montrées : elles ne doivent pas garder la pastille allumée). Meilleur effort.
 */
export async function marquerNotificationsVues(utilisateurId: string, ids: readonly number[], plusAncienneAffichee: string | null): Promise<void> {
  if (ids.length === 0) return;
  const db = creerClientAdmin() as unknown as SupabaseClient;
  const maintenant = new Date().toISOString();
  const base = () => db.from("client_notifications").update({ vue_le: maintenant }).eq("utilisateur_id", utilisateurId).is("vue_le", null);
  await base().in("id", [...ids]).then(() => undefined, () => undefined);
  if (plusAncienneAffichee) await base().lt("cree_le", plusAncienneAffichee).then(() => undefined, () => undefined);
}

/** Nombre de notifications non vues (pastille) ; 0 avant la migration ou en cas de panne. */
export async function compterNotificationsNouvelles(utilisateurId: string): Promise<number> {
  try {
    const { count, error } = await (creerClientAdmin() as unknown as SupabaseClient)
      .from("client_notifications")
      .select("id", { count: "exact", head: true })
      .eq("utilisateur_id", utilisateurId)
      .is("vue_le", null);
    return error ? 0 : (count ?? 0);
  } catch {
    return 0;
  }
}
