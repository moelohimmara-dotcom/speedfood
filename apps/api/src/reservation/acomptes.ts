import type { SupabaseClient } from "@supabase/supabase-js";
import type { ErreurApi } from "@speedfood/shared/contracts/erreurs";
import type { AcomptesRestaurant, EtatAcompte } from "@speedfood/shared/contracts/acomptes";
import type { Deps } from "../types.ts";
import { MESSAGE_BASE_INDISPONIBLE } from "./regles.ts";

/**
 * Acomptes de réservation, vue du restaurateur (SF-PIVOT-003, lot 7). La fonction SQL n'est ouverte qu'à la clé de service et revérifie l'appartenance
 * du compte au restaurant ; le restaurant vient du contexte du compte, jamais d'une valeur reçue. Lecture seule : aucun paiement ne passe par ici.
 */
export type ResultatAcomptes = { etat: "ok"; liste: AcomptesRestaurant } | { etat: "refus"; code: string };

export interface PortsAcomptes {
  lire(restaurantId: string, operateurId: string): Promise<ResultatAcomptes>;
}

const REFUS: Record<string, ErreurApi> = {
  NON_MEMBRE: { code: "NON_AUTORISE", message: "Ce compte n'est pas rattaché à ce restaurant." },
};

export function creerServiceAcomptes(p: PortsAcomptes): Deps["acomptes"] {
  return {
    async lire(ctx, operateurId) {
      const r = await p.lire(ctx.restaurantId, operateurId);
      if (r.etat === "ok") return { ok: true as const, liste: r.liste };
      return { ok: false as const, erreur: REFUS[r.code] ?? { code: "ERREUR_SERVEUR", message: MESSAGE_BASE_INDISPONIBLE } };
    },
  };
}

type Objet = Record<string, unknown>;

export function creerAccesAcomptes(d: { admin(): SupabaseClient }): PortsAcomptes {
  return {
    async lire(restaurantId, operateurId) {
      const { data, error } = await d.admin().rpc("fn_acomptes_restaurant", { p_restaurant_id: restaurantId, p_operateur: operateurId });
      const r = data as Objet | null;
      if (error || !r) throw new Error("ACOMPTES_INDISPONIBLES");
      if (r.etat !== "ok") return { etat: "refus", code: String(r.code) };
      return {
        etat: "ok",
        liste: {
          actif: r.actif === true,
          acomptes: ((r.acomptes ?? []) as Objet[]).map((a) => ({
            reference: String(a.reference),
            creneau: String(a.creneau),
            nbPersonnes: Number(a.nb_personnes),
            statut: String(a.statut),
            etat: String(a.etat) as EtatAcompte,
            montantGnf: Number(a.montant_gnf),
            echeanceLe: a.echeance_le === null ? null : String(a.echeance_le),
            payeLe: a.paye_le === null ? null : String(a.paye_le),
          })),
        },
      };
    },
  };
}
