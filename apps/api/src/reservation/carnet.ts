import type { SupabaseClient } from "@supabase/supabase-js";
import { projeterEntreeCarnet, type EntreeCarnet, type SaisieCarnet } from "@speedfood/shared/contracts/carnet";
import type { ErreurApi } from "@speedfood/shared/contracts/erreurs";
import { bornesDuJour, lireJourReservation } from "@speedfood/shared/contracts/reservation";
import type { Deps } from "../types.ts";
import { MESSAGE_BASE_INDISPONIBLE, actionsPossibles } from "./regles.ts";

/**
 * Carnet du jour (SF-PIVOT-003, lot 3). La LECTURE passe par le client du jeton (RLS) et filtre sur le restaurant de l'appartenance ; la SAISIE passe par la fonction
 * SQL avec la clé de service, avec ce même restaurant et le compte du jeton, qu'elle revérifie.
 */
export type EntreeLue = Omit<EntreeCarnet, "actionsPossibles">;
export type ResultatSaisie = { etat: "creee" } | { etat: "refus"; code: string };

export interface PortsCarnet {
  maintenant(): Date;
  lireJour(client: unknown, restaurantId: string, debut: Date, fin: Date): Promise<EntreeLue[]>;
  saisir(restaurantId: string, operateurId: string, saisie: SaisieCarnet): Promise<ResultatSaisie>;
}

const REFUS: Record<string, ErreurApi> = {
  CAPACITE: { code: "CONFLIT_ETAT", message: "Il n'y a plus assez de place à cette heure-là." },
  CRENEAU: { code: "VALIDATION", message: "Cette heure est trop ancienne ou trop éloignée (12 heures en arrière, 60 jours en avant au plus)." },
  TELEPHONE: { code: "VALIDATION", message: "Le numéro est obligatoire pour une réservation par téléphone." },
  NON_MEMBRE: { code: "NON_AUTORISE", message: "Ce compte n'est pas rattaché à ce restaurant." },
  RESTAURANT_INDISPONIBLE: { code: "CONFLIT_ETAT", message: "Ce restaurant est suspendu : aucune réservation ne peut être notée." },
};

export function creerServiceCarnet(p: PortsCarnet): Deps["carnet"] {
  return {
    async lire(ctx, jour) {
      const maintenant = p.maintenant();
      const jourLu = jour === null ? maintenant.toISOString().slice(0, 10) : lireJourReservation(jour);
      if (jourLu === null) return { ok: false as const, erreur: { code: "VALIDATION" as const, message: "Jour invalide. Utilisez le format AAAA-MM-JJ." } };
      const { debut, fin } = bornesDuJour(jourLu);
      const lues = await p.lireJour(ctx.supabase, ctx.restaurantId, debut, fin);
      return { ok: true as const, jour: jourLu, entrees: lues.map((e) => ({ ...e, actionsPossibles: actionsPossibles(e.statut, Date.parse(e.creneau), maintenant.getTime()) })) };
    },
    async saisir(ctx, operateurId, saisie) {
      const r = await p.saisir(ctx.restaurantId, operateurId, saisie);
      if (r.etat === "creee") return { ok: true as const };
      return { ok: false as const, erreur: REFUS[r.code] ?? { code: "ERREUR_SERVEUR" as const, message: MESSAGE_BASE_INDISPONIBLE } };
    },
  };
}

const COLONNES = "id, reference, nom_client, telephone, nb_personnes, creneau, note, statut, motif_refus, cree_le, origine";
type Ligne = Record<string, unknown>;
const iso = (v: unknown) => new Date(String(v)).toISOString();

export function creerAccesCarnet(d: { admin(): SupabaseClient }): Omit<PortsCarnet, "maintenant"> {
  return {
    async lireJour(client, restaurantId, debut, fin) {
      const { data, error } = await (client as SupabaseClient)
        .from("reservations_table")
        .select(COLONNES)
        .eq("restaurant_id", restaurantId)
        .gte("creneau", debut.toISOString())
        .lt("creneau", fin.toISOString())
        .order("creneau", { ascending: true })
        .order("id", { ascending: true })
        .limit(500);
      if (error) throw new Error("CARNET_INDISPONIBLE");
      return ((data ?? []) as unknown as Ligne[]).map((l) => {
        const e = projeterEntreeCarnet({
          id: l.id, reference: l.reference, nom: l.nom_client, telephone: l.telephone ?? null, nbPersonnes: l.nb_personnes, creneau: iso(l.creneau), note: l.note,
          statut: l.statut, motif: l.motif_refus, creeLe: iso(l.cree_le), origine: l.origine, actionsPossibles: [],
        });
        if (!e) throw new Error("CARNET_ILLISIBLE");
        const { actionsPossibles: _actions, ...reste } = e;
        return reste;
      });
    },
    async saisir(restaurantId, operateurId, s) {
      const { data, error } = await d.admin().rpc("fn_creer_reservation_saisie", {
        p_restaurant_id: restaurantId, p_operateur: operateurId, p_origine: s.origine, p_nom: s.nom, p_telephone: s.telephone, p_nb_personnes: s.nbPersonnes, p_creneau: s.creneau, p_note: s.note,
      });
      const r = data as { etat?: unknown; code?: unknown } | null;
      if (error || !r) throw new Error("SAISIE_IMPOSSIBLE");
      return r.etat === "creee" ? { etat: "creee" } : { etat: "refus", code: String(r.code) };
    },
  };
}
