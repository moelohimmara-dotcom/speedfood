"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { creerClientServeur } from "@/lib/db/server";
import { journaliserActionSysteme } from "./audit";
import { verifierPermission } from "./contexte";

/**
 * Réglages des offres sur créneau et de la commission par couvert (lot 1c The Fork) : écran `/system/parametres/reservation`, réservé à `super_admin` (permission `parametres.editer`).
 * Lecture et écriture par la session : la RLS de `parametres_application` (super administrateur seulement) reste la dernière défense, et la base revérifie les bornes.
 * La commission est seulement ENREGISTRÉE sur chaque réservation honorée, au montant en vigueur à ce moment-là ; rien n'est facturé dans ce lot.
 */

export interface EtatActionReservationOffres {
  erreur?: string;
  succes?: boolean;
}

export interface ReglagesReservationOffres {
  remiseMin: number;
  remiseMax: number;
  commissionParCouvertGnf: number;
}

const COLONNES = "offre_remise_min_pct, offre_remise_max_pct, reservation_commission_par_couvert_gnf";
/** Colonnes ajoutées par la migration 20261210120000, absentes des types générés : client non typé pour ces deux requêtes seulement. */
const session = async () => (await creerClientServeur()) as unknown as SupabaseClient;

export async function lireReglagesReservationOffres(): Promise<ReglagesReservationOffres> {
  await verifierPermission("parametres.editer");
  const { data } = await (await session()).from("parametres_application").select(COLONNES).eq("id", true).maybeSingle();
  const l = (data ?? {}) as Record<string, unknown>;
  return {
    remiseMin: typeof l.offre_remise_min_pct === "number" ? l.offre_remise_min_pct : 10,
    remiseMax: typeof l.offre_remise_max_pct === "number" ? l.offre_remise_max_pct : 50,
    commissionParCouvertGnf: typeof l.reservation_commission_par_couvert_gnf === "number" ? l.reservation_commission_par_couvert_gnf : 0,
  };
}

const entier = (brut: FormDataEntryValue | null) => {
  const t = String(brut ?? "").replace(/\s/g, "");
  return /^\d{1,7}$/.test(t) ? Number(t) : Number.NaN;
};

export async function modifierReglagesReservationOffresAction(_prec: EtatActionReservationOffres, formData: FormData): Promise<EtatActionReservationOffres> {
  const contexte = await verifierPermission("parametres.editer");
  const min = entier(formData.get("remise_min"));
  const max = entier(formData.get("remise_max"));
  const commission = entier(formData.get("commission_par_couvert"));
  const palier = (p: number) => Number.isInteger(p) && p >= 5 && p <= 90 && p % 5 === 0;
  if (!palier(min) || !palier(max) || min > max) return { erreur: "Les bornes de la remise vont de 5 à 90 %, par paliers de 5, la plus petite d'abord." };
  if (!Number.isInteger(commission) || commission < 0 || commission > 1_000_000) return { erreur: "La commission par couvert est un montant entier en GNF, de 0 à 1 000 000." };

  const { error } = await (await session())
    .from("parametres_application")
    .update({ offre_remise_min_pct: min, offre_remise_max_pct: max, reservation_commission_par_couvert_gnf: commission })
    .eq("id", true);
  if (error) return { erreur: "Impossible d'enregistrer ces réglages. Réessayez dans un instant." };

  await journaliserActionSysteme(contexte, {
    action: "reservation.reglages_offres_modifies",
    cibleType: "parametres_application",
    cibleId: "singleton",
    motif: `Remise des offres de ${min} à ${max} % ; commission de ${commission} GNF par couvert sur les réservations honorées`,
  });
  revalidatePath("/system/parametres/reservation");
  return { succes: true };
}
