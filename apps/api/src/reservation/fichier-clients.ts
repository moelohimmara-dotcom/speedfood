import type { SupabaseClient } from "@supabase/supabase-js";
import type { ErreurApi } from "@speedfood/shared/contracts/erreurs";
import type { ClientFichier } from "@speedfood/shared/contracts/fichier-clients";
import type { Deps } from "../types.ts";
import { MESSAGE_BASE_INDISPONIBLE } from "./regles.ts";

/**
 * Fichier clients (SF-PIVOT-003, lot 5). Les fonctions SQL ne sont ouvertes qu'à la clé de service et revérifient l'appartenance du compte au restaurant ;
 * le restaurant vient du contexte du compte, jamais d'une valeur reçue. Le fichier est calculé dans UN restaurant : aucun partage.
 */
export type ResultatLecture = { etat: "ok"; clients: ClientFichier[] } | { etat: "refus"; code: string };
export type ResultatNote = { etat: "notee" } | { etat: "refus"; code: string };

export interface PortsFichierClients {
  lire(restaurantId: string, operateurId: string): Promise<ResultatLecture>;
  noter(restaurantId: string, operateurId: string, telephone: string, note: string): Promise<ResultatNote>;
}

const REFUS: Record<string, ErreurApi> = {
  NON_MEMBRE: { code: "NON_AUTORISE", message: "Ce compte n'est pas rattaché à ce restaurant." },
  CLIENT: { code: "INTROUVABLE", message: "Ce client n'est pas dans votre fichier." },
  NOTE: { code: "VALIDATION", message: "La note est trop longue." },
};
const refus = (code: string): { ok: false; erreur: ErreurApi } => ({ ok: false, erreur: REFUS[code] ?? { code: "ERREUR_SERVEUR", message: MESSAGE_BASE_INDISPONIBLE } });

export function creerServiceFichierClients(p: PortsFichierClients): Deps["fichierClients"] {
  return {
    async lire(ctx, operateurId) {
      const r = await p.lire(ctx.restaurantId, operateurId);
      return r.etat === "refus" ? refus(r.code) : { ok: true as const, clients: r.clients };
    },
    async noter(ctx, operateurId, telephone, note) {
      const r = await p.noter(ctx.restaurantId, operateurId, telephone, note);
      return r.etat === "refus" ? refus(r.code) : { ok: true as const };
    },
  };
}

type Ligne = Record<string, unknown>;

export function creerAccesFichierClients(d: { admin(): SupabaseClient }): PortsFichierClients {
  return {
    async lire(restaurantId, operateurId) {
      const { data, error } = await d.admin().rpc("fn_fichier_clients", { p_restaurant_id: restaurantId, p_operateur: operateurId });
      const r = data as { etat?: unknown; code?: unknown; clients?: unknown } | null;
      if (error || !r) throw new Error("FICHIER_INDISPONIBLE");
      if (r.etat !== "ok") return { etat: "refus", code: String(r.code) };
      if (!Array.isArray(r.clients)) throw new Error("FICHIER_INDISPONIBLE");
      return {
        etat: "ok",
        clients: (r.clients as Ligne[]).map((l) => ({
          telephone: String(l.telephone),
          nom: String(l.nom),
          visites: Number(l.visites),
          absences: Number(l.absences),
          aVenir: Number(l.a_venir),
          derniereVenue: l.derniere_venue === null || l.derniere_venue === undefined ? null : new Date(String(l.derniere_venue)).toISOString(),
          plats: ((l.plats ?? []) as Ligne[]).map((p) => ({ nom: String(p.nom), quantite: Number(p.quantite) })),
          note: l.note === null || l.note === undefined ? null : String(l.note),
        })),
      };
    },
    async noter(restaurantId, operateurId, telephone, note) {
      const { data, error } = await d.admin().rpc("fn_noter_client", { p_restaurant_id: restaurantId, p_operateur: operateurId, p_telephone: telephone, p_note: note });
      const r = data as { etat?: unknown; code?: unknown } | null;
      if (error || !r) throw new Error("NOTE_IMPOSSIBLE");
      return r.etat === "notee" ? { etat: "notee" } : { etat: "refus", code: String(r.code) };
    },
  };
}
