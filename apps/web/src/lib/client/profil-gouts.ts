import "server-only";
import { lireChoix } from "@/lib/suivi/service";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { creerClientServeur } from "@/lib/db/server";
import { creerClientAdmin } from "@/lib/db/admin";
import { construireProfil, type CommandeProfil, type ProfilGouts } from "@/lib/menu/profil-gouts";

/** Commandes lues pour le profil : les plus récentes, au plus (la décroissance rend les plus anciennes négligeables). */
const COMMANDES_PROFIL = 100;

export interface ContexteProfil {
  /** Le visiteur est connecté. */
  connecte: boolean;
  /** Profil de goûts, ou `null` : pas connecté, suggestions coupées, ou aucune commande. */
  profil: ProfilGouts | null;
  /** Identifiant du compte, pour les lectures serveur qui en dépendent (« Commander à nouveau ») ; jamais envoyé au navigateur. */
  utilisateurId: string | null;
}

/**
 * Profil de goûts du client connecté (lot 2 de la recherche, 01/12/2026), mémorisé par requête. Respecte l'interrupteur « Suggestions
 * personnalisées » de « Mes préférences » (activé par défaut). Commandes lues avec la clé de service et FILTRÉES sur l'identité de la session,
 * comme « Mes commandes » ; seules les commandes réelles et abouties comptent (ni essais, ni annulées, ni refusées).
 * Ne lève jamais : une panne donne une page neutre.
 */
export const lireProfilGouts = cache(async (): Promise<ContexteProfil> => {
  try {
    const supabase = await creerClientServeur();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { connecte: false, profil: null, utilisateurId: null };
    const { data: reglage } = await (supabase as unknown as SupabaseClient)
      .from("client_profils")
      .select("suggestions_personnalisees")
      .eq("utilisateur_id", user.id)
      .maybeSingle();
    if ((reglage as { suggestions_personnalisees?: boolean } | null)?.suggestions_personnalisees === false) return { connecte: true, profil: null, utilisateurId: user.id };
    // « Effacer mon historique » : les commandes antérieures ne servent plus.
    const effaceLe = (await lireChoix(user.id))?.effaceLe ?? "1970-01-01T00:00:00Z";
    const { data } = await creerClientAdmin()
      .from("orders")
      .select("cree_le, restaurant_id, order_items(menu_item_id, nom, quantite)")
      .eq("client_user_id", user.id)
      .gt("cree_le", effaceLe)
      .eq("est_test", false)
      .not("statut", "in", "(annulee,refusee)")
      .order("cree_le", { ascending: false })
      .limit(COMMANDES_PROFIL);
    const commandes: CommandeProfil[] = (data ?? []).map((o) => ({
      creeLe: o.cree_le,
      restaurantId: o.restaurant_id,
      lignes: (o.order_items ?? []).map((l) => ({ menuItemId: l.menu_item_id, nom: l.nom, quantite: l.quantite })),
    }));
    const profil = construireProfil(commandes, new Date());
    return { connecte: true, profil: profil.commandes > 0 ? profil : null, utilisateurId: user.id };
  } catch {
    console.error("profil_gouts_illisible");
    return { connecte: false, profil: null, utilisateurId: null };
  }
});
