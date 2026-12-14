import type { SupabaseClient } from "@supabase/supabase-js";
import type { Precommande } from "@speedfood/shared/contracts/precommande";
import type { Deps } from "../types.ts";

/**
 * Plats précommandés (SF-PIVOT-003, lot 2), lecture. La table n'est ouverte qu'au rôle de service : chaque requête filtre ELLE-MÊME sur le compte (côté client)
 * ou sur le restaurant de l'appartenance (côté restaurateur), jamais sur une valeur reçue.
 */
export interface PortsPrecommandes {
  deClient(utilisateurId: string, ids: string[]): Promise<Precommande[]>;
  deRestaurant(restaurantId: string, ids: string[]): Promise<Precommande[]>;
}

export function creerServicePrecommandes(p: PortsPrecommandes): Deps["precommandes"] {
  return {
    async deClient(utilisateurId, ids) {
      return { ok: true as const, precommandes: await p.deClient(utilisateurId, ids) };
    },
    async deRestaurant(ctx, ids) {
      return { ok: true as const, precommandes: await p.deRestaurant(ctx.restaurantId, ids) };
    },
  };
}

type Ligne = Record<string, unknown>;
/** La base rend au plus 1000 lignes par requête : 40 réservations de 20 lignes au plus restent en dessous. */
const RESERVATIONS_PAR_REQUETE = 40;

export function creerAccesPrecommandes(d: { admin(): SupabaseClient }): PortsPrecommandes {
  async function lire(colonne: "client_user_id" | "restaurant_id", valeur: string, ids: string[]): Promise<Precommande[]> {
    const parReservation = new Map<string, Precommande>();
    for (let debut = 0; debut < ids.length; debut += RESERVATIONS_PAR_REQUETE) {
      const { data, error } = await d.admin()
        .from("reservation_plats")
        .select(`reservation_id, nom, prix_unitaire_gnf, quantite, options, position, reservations_table!inner(${colonne}, offre_pourcentage, offres_creneau(portee))`)
        .in("reservation_id", ids.slice(debut, debut + RESERVATIONS_PAR_REQUETE))
        .eq(`reservations_table.${colonne}`, valeur)
        .order("reservation_id", { ascending: true })
        .order("position", { ascending: true });
      if (error) throw new Error("PRECOMMANDES_INDISPONIBLES");
      for (const l of (data ?? []) as unknown as Ligne[]) {
        const id = String(l.reservation_id);
        let p = parReservation.get(id);
        if (!p) {
          const r = l.reservations_table as { offre_pourcentage?: number | null; offres_creneau?: { portee?: string | null } | null } | null;
          const remise = r?.offres_creneau?.portee === "toute_carte" && typeof r.offre_pourcentage === "number" ? r.offre_pourcentage : null;
          p = { reservationId: id, remisePct: remise, plats: [] };
          parReservation.set(id, p);
        }
        const options = Array.isArray(l.options) ? (l.options as { nom?: unknown }[]).map((o) => String(o.nom ?? "")) : [];
        p.plats.push({ nom: String(l.nom), prixUnitaireGnf: Number(l.prix_unitaire_gnf), quantite: Number(l.quantite), options });
      }
    }
    return [...parReservation.values()];
  }
  return {
    deClient: (utilisateurId, ids) => lire("client_user_id", utilisateurId, ids),
    deRestaurant: (restaurantId, ids) => lire("restaurant_id", restaurantId, ids),
  };
}
