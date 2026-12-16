import type { SupabaseClient } from "@supabase/supabase-js";
import type { ErreurApi } from "@speedfood/shared/contracts/erreurs";
import type { AcompteClient, EtatAcompte, VueAcompteClient } from "@speedfood/shared/contracts/acomptes";
import type { Deps } from "../types.ts";
import { MESSAGE_BASE_INDISPONIBLE } from "./regles.ts";

/**
 * Acompte de réservation, vue et paiement SIMULÉ du client (SF-PIVOT-003, lot 7b). Les fonctions SQL ne sont ouvertes qu'à la clé de service et revérifient que la
 * réservation appartient au compte ; le compte vient du jeton, jamais d'une valeur reçue. Le paiement simulé est refusé par la base pour un restaurant qui n'est pas
 * de démonstration : aucun vrai paiement ne passe par ici.
 */
export type ResultatAcompteClient<T> = ({ etat: "ok" } & T) | { etat: "refus"; code: string };

export interface PortsAcompteClient {
  lireClient(utilisateurId: string, reservationId: string): Promise<ResultatAcompteClient<{ vue: VueAcompteClient }>>;
  payerSimulation(utilisateurId: string, reservationId: string): Promise<ResultatAcompteClient<object>>;
}

const REFUS: Record<string, ErreurApi> = {
  INTROUVABLE: { code: "INTROUVABLE", message: "Réservation introuvable." },
  ETAT: { code: "CONFLIT_ETAT", message: "Aucun acompte n'est attendu pour cette réservation." },
  ECHEANCE: { code: "CONFLIT_ETAT", message: "Le délai pour payer l'acompte est dépassé." },
  REEL: { code: "NON_AUTORISE", message: "Le paiement de démonstration n'est pas disponible pour ce restaurant." },
};
const traduire = (code: string): ErreurApi => REFUS[code] ?? { code: "ERREUR_SERVEUR", message: MESSAGE_BASE_INDISPONIBLE };

export function creerServiceAcompteClient(p: PortsAcompteClient): Deps["acompteClient"] {
  return {
    async lire(utilisateurId, reservationId) {
      const r = await p.lireClient(utilisateurId, reservationId);
      return r.etat === "ok" ? { ok: true as const, vue: r.vue } : { ok: false as const, erreur: traduire(r.code) };
    },
    async payerSimulation(utilisateurId, reservationId) {
      const r = await p.payerSimulation(utilisateurId, reservationId);
      return r.etat === "ok" ? { ok: true as const } : { ok: false as const, erreur: traduire(r.code) };
    },
  };
}

type Objet = Record<string, unknown>;
const dateOuNull = (v: unknown) => (v === null || v === undefined ? null : String(v));

export function creerAccesAcompteClient(d: { admin(): SupabaseClient }): PortsAcompteClient {
  return {
    async lireClient(utilisateurId, reservationId) {
      const { data, error } = await d.admin().rpc("fn_acompte_pour_client", { p_utilisateur: utilisateurId, p_reservation: reservationId });
      const r = data as Objet | null;
      if (error || !r) throw new Error("ACOMPTE_INDISPONIBLE");
      if (r.etat !== "ok") return { etat: "refus", code: String(r.code) };
      const a = r.acompte as Objet | null;
      const acompte: AcompteClient | null = a
        ? { etat: String(a.etat) as EtatAcompte, montantGnf: Number(a.montant_gnf), echeanceLe: dateOuNull(a.echeance_le), payeLe: dateOuNull(a.paye_le), rembourseLe: dateOuNull(a.rembourse_le) }
        : null;
      return { etat: "ok", vue: { simulation: r.simulation === true, acompte } };
    },
    async payerSimulation(utilisateurId, reservationId) {
      const { data, error } = await d.admin().rpc("fn_acompte_payer_simulation", { p_utilisateur: utilisateurId, p_reservation: reservationId });
      const r = data as Objet | null;
      if (error || !r) throw new Error("ACOMPTE_INDISPONIBLE");
      return r.etat === "ok" ? { etat: "ok" } : { etat: "refus", code: String(r.code) };
    },
  };
}
