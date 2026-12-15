import type { SupabaseClient } from "@supabase/supabase-js";
import type { ErreurApi } from "@speedfood/shared/contracts/erreurs";
import { bornesDuJour, lireJourReservation } from "@speedfood/shared/contracts/reservation";
import type { AffectationJour, TableSalle, ValeursModificationTable, ValeursTable } from "@speedfood/shared/contracts/salle";
import type { Deps } from "../types.ts";
import { MESSAGE_BASE_INDISPONIBLE } from "./regles.ts";

/**
 * Plan de salle (SF-PIVOT-003, lot 4). Les deux tables ne sont ouvertes qu'à la clé de service : CHAQUE requête filtre sur le restaurant de l'appartenance du compte,
 * jamais sur une valeur reçue. L'affectation passe par la fonction SQL, qui revérifie l'appartenance et refuse les chevauchements.
 */
export type ResultatTable = { etat: "creee" | "modifiee" } | { etat: "refus"; code: string };
export type ResultatAffectation = { etat: "affectee" } | { etat: "refus"; code: string };

export interface PortsSalle {
  maintenant(): Date;
  lirePlan(restaurantId: string, debut: Date, fin: Date): Promise<{ tables: TableSalle[]; affectations: AffectationJour[] }>;
  creerTable(restaurantId: string, valeurs: ValeursTable): Promise<ResultatTable>;
  modifierTable(restaurantId: string, id: string, valeurs: ValeursModificationTable): Promise<ResultatTable | { etat: "introuvable" }>;
  affecter(restaurantId: string, operateurId: string, reservationId: string, tableIds: string[]): Promise<ResultatAffectation>;
}

const REFUS: Record<string, ErreurApi> = {
  NUMERO_PRIS: { code: "CONFLIT_ETAT", message: "Ce numéro de table existe déjà." },
  TABLE_RESERVEE: { code: "CONFLIT_ETAT", message: "Cette table a encore des réservations à venir : déplacez-les avant de la désactiver." },
  TABLE_OCCUPEE: { code: "CONFLIT_ETAT", message: "Une de ces tables est déjà prise à ce moment-là." },
  TABLE: { code: "VALIDATION", message: "Une des tables choisies n'existe pas, est désactivée ou est en double." },
  RESERVATION: { code: "INTROUVABLE", message: "Réservation introuvable." },
  ETAT: { code: "CONFLIT_ETAT", message: "Cette réservation est terminée : elle n'a plus besoin de table." },
  NON_MEMBRE: { code: "NON_AUTORISE", message: "Ce compte n'est pas rattaché à ce restaurant." },
};
const refus = (code: string): { ok: false; erreur: ErreurApi } => ({ ok: false, erreur: REFUS[code] ?? { code: "ERREUR_SERVEUR", message: MESSAGE_BASE_INDISPONIBLE } });

export function creerServiceSalle(p: PortsSalle): Deps["salle"] {
  return {
    async lire(ctx, jour) {
      const jourLu = jour === null ? p.maintenant().toISOString().slice(0, 10) : lireJourReservation(jour);
      if (jourLu === null) return { ok: false as const, erreur: { code: "VALIDATION" as const, message: "Jour invalide. Utilisez le format AAAA-MM-JJ." } };
      const { debut, fin } = bornesDuJour(jourLu);
      return { ok: true as const, jour: jourLu, ...(await p.lirePlan(ctx.restaurantId, debut, fin)) };
    },
    async creerTable(ctx, valeurs) {
      const r = await p.creerTable(ctx.restaurantId, valeurs);
      return r.etat === "refus" ? refus(r.code) : { ok: true as const };
    },
    async modifierTable(ctx, id, valeurs) {
      const r = await p.modifierTable(ctx.restaurantId, id, valeurs);
      if (r.etat === "introuvable") return { ok: false as const, erreur: { code: "INTROUVABLE" as const, message: "Table introuvable." } };
      return r.etat === "refus" ? refus(r.code) : { ok: true as const };
    },
    async affecter(ctx, operateurId, reservationId, tableIds) {
      const r = await p.affecter(ctx.restaurantId, operateurId, reservationId, tableIds);
      return r.etat === "refus" ? refus(r.code) : { ok: true as const };
    },
  };
}

type Ligne = Record<string, unknown>;
const COLONNES_TABLE = "id, numero, places, zone, active";

export function creerAccesSalle(d: { admin(): SupabaseClient }): Omit<PortsSalle, "maintenant"> {
  return {
    async lirePlan(restaurantId, debut, fin) {
      const [tables, affectations] = await Promise.all([
        d.admin().from("restaurant_tables").select(COLONNES_TABLE).eq("restaurant_id", restaurantId).order("zone", { ascending: true }).order("numero", { ascending: true }).limit(500),
        d.admin().from("reservation_tables").select("reservation_id, table_id").eq("restaurant_id", restaurantId).eq("actif", true).lt("debut", fin.toISOString()).gt("fin", debut.toISOString()).limit(2000),
      ]);
      if (tables.error || affectations.error) throw new Error("SALLE_INDISPONIBLE");
      const parReservation = new Map<string, string[]>();
      for (const l of (affectations.data ?? []) as unknown as Ligne[]) {
        const id = String(l.reservation_id);
        parReservation.set(id, [...(parReservation.get(id) ?? []), String(l.table_id)]);
      }
      return {
        tables: ((tables.data ?? []) as unknown as Ligne[]).map((l) => ({ id: String(l.id), numero: String(l.numero), places: Number(l.places), zone: String(l.zone), active: l.active === true })),
        affectations: [...parReservation].map(([reservationId, tableIds]) => ({ reservationId, tableIds })),
      };
    },
    async creerTable(restaurantId, v) {
      const { error } = await d.admin().from("restaurant_tables").insert({ restaurant_id: restaurantId, numero: v.numero, places: v.places, zone: v.zone });
      if (!error) return { etat: "creee" };
      if (error.code === "23505") return { etat: "refus", code: "NUMERO_PRIS" };
      throw new Error("SALLE_INDISPONIBLE");
    },
    async modifierTable(restaurantId, id, v) {
      if (v.active === false) {
        const { count, error } = await d.admin().from("reservation_tables").select("reservation_id", { count: "exact", head: true }).eq("table_id", id).eq("restaurant_id", restaurantId).eq("actif", true).gt("fin", new Date().toISOString());
        if (error) throw new Error("SALLE_INDISPONIBLE");
        if ((count ?? 0) > 0) return { etat: "refus", code: "TABLE_RESERVEE" };
      }
      const maj: { places?: number; zone?: string; active?: boolean } = {};
      if (v.places !== undefined) maj.places = v.places;
      if (v.zone !== undefined) maj.zone = v.zone;
      if (v.active !== undefined) maj.active = v.active;
      const { data, error } = await d.admin().from("restaurant_tables").update(maj).eq("id", id).eq("restaurant_id", restaurantId).select("id");
      if (error) throw new Error("SALLE_INDISPONIBLE");
      return (data ?? []).length === 0 ? { etat: "introuvable" } : { etat: "modifiee" };
    },
    async affecter(restaurantId, operateurId, reservationId, tableIds) {
      const { data, error } = await d.admin().rpc("fn_affecter_tables_reservation", { p_restaurant_id: restaurantId, p_operateur: operateurId, p_reservation_id: reservationId, p_tables: tableIds });
      const r = data as { etat?: unknown; code?: unknown } | null;
      if (error || !r) throw new Error("AFFECTATION_IMPOSSIBLE");
      return r.etat === "affectee" ? { etat: "affectee" } : { etat: "refus", code: String(r.code) };
    },
  };
}
