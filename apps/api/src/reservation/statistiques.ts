import type { SupabaseClient } from "@supabase/supabase-js";
import type { ErreurApi } from "@speedfood/shared/contracts/erreurs";
import type { PeriodeStatistiques, StatistiquesReservations } from "@speedfood/shared/contracts/statistiques";
import type { Deps } from "../types.ts";
import { MESSAGE_BASE_INDISPONIBLE } from "./regles.ts";

/**
 * Statistiques des réservations (SF-PIVOT-003, lot 6). La fonction SQL n'est ouverte qu'à la clé de service et revérifie l'appartenance du compte au
 * restaurant ; le restaurant vient du contexte du compte, jamais d'une valeur reçue.
 */
export type ResultatStatistiques = { etat: "ok"; statistiques: StatistiquesReservations } | { etat: "refus"; code: string };

export interface PortsStatistiques {
  lire(restaurantId: string, operateurId: string, jours: PeriodeStatistiques): Promise<ResultatStatistiques>;
}

const REFUS: Record<string, ErreurApi> = {
  NON_MEMBRE: { code: "NON_AUTORISE", message: "Ce compte n'est pas rattaché à ce restaurant." },
  PERIODE: { code: "VALIDATION", message: "Période invalide : 7, 30 ou 90 jours." },
};

export function creerServiceStatistiques(p: PortsStatistiques): Deps["statistiques"] {
  return {
    async lire(ctx, operateurId, jours) {
      const r = await p.lire(ctx.restaurantId, operateurId, jours);
      if (r.etat === "ok") return { ok: true as const, statistiques: r.statistiques };
      return { ok: false as const, erreur: REFUS[r.code] ?? { code: "ERREUR_SERVEUR", message: MESSAGE_BASE_INDISPONIBLE } };
    },
  };
}

type Objet = Record<string, unknown>;
const n = (v: unknown) => Number(v);

export function creerAccesStatistiques(d: { admin(): SupabaseClient }): PortsStatistiques {
  return {
    async lire(restaurantId, operateurId, jours) {
      const { data, error } = await d.admin().rpc("fn_statistiques_reservations", { p_restaurant_id: restaurantId, p_operateur: operateurId, p_jours: jours });
      const r = data as Objet | null;
      if (error || !r) throw new Error("STATISTIQUES_INDISPONIBLES");
      if (r.etat !== "ok") return { etat: "refus", code: String(r.code) };
      const res = r.reservations as Objet;
      const cv = r.couverts as Objet;
      const pl = r.plats as Objet;
      const og = r.origines as Objet;
      return {
        etat: "ok",
        statistiques: {
          demonstration: r.demonstration === true,
          joursPeriode: jours,
          reservations: { total: n(res.total), enAttente: n(res.en_attente), confirmees: n(res.confirmees), refusees: n(res.refusees), annulees: n(res.annulees), honorees: n(res.honorees), nonHonorees: n(res.non_honorees) },
          couverts: { reserves: n(cv.reserves), honores: n(cv.honores), nonHonores: n(cv.non_honores) },
          tauxConfirmation: r.taux_confirmation === null ? null : n(r.taux_confirmation),
          tauxAbsence: r.taux_absence === null ? null : n(r.taux_absence),
          plats: { portions: n(pl.portions), top: ((pl.top ?? []) as Objet[]).map((t) => ({ nom: String(t.nom), quantite: n(t.quantite) })) },
          origines: { enLigne: n(og.en_ligne), telephone: n(og.telephone), passage: n(og.passage) },
          serie: ((r.serie ?? []) as Objet[]).map((j) => ({ jour: String(j.jour), reservations: n(j.reservations), couverts: n(j.couverts) })),
        },
      };
    },
  };
}
