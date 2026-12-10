import type { SupabaseClient } from "@supabase/supabase-js";
import type { ErreurApi } from "@speedfood/shared/contracts/erreurs";
import { lireJourReservation } from "@speedfood/shared/contracts/reservation";
import {
  TYPES_OFFRE_LOT1,
  composerLibelleOffre,
  lireOffreRestaurant,
  type OffreDeReservation,
  type OffreDuJour,
  type OffreRestaurant,
  type ValeursOffre,
} from "@speedfood/shared/contracts/offres-creneau";
import type { ContexteRestaurant, Deps } from "../types.ts";
import { MESSAGE_BASE_INDISPONIBLE } from "./regles.ts";

/**
 * Offres sur créneau (concept The Fork, lot 1b). Tout est derrière l'interrupteur `offres_creneau` (console de l'équipe), COUPÉ par défaut : coupé ou illisible, les routes du restaurateur
 * refusent et les offres du jour sont vides. Les tables d'offres ne s'ouvrent qu'au rôle de service : le restaurant vient TOUJOURS de l'appartenance du compte (`ctx.restaurantId`), jamais du corps.
 * La création passe par `fn_creer_offre_creneau` (bornes de la remise réglées par l'équipe, refus d'un chevauchement, verrou par restaurant).
 */

export type ResultatCreationOffre = { ok: true; id: string } | { ok: false; code: string; min?: number; max?: number };

export interface PortsOffres {
  maintenant(): Date;
  ouvertes(): Promise<boolean>;
  bornes(): Promise<{ min: number; max: number }>;
  /** Les offres du restaurant encore en cours ou terminées depuis `depuis` (AAAA-MM-JJ), les plus récentes d'abord. */
  lister(restaurantId: string, depuis: string): Promise<OffreRestaurant[]>;
  lire(restaurantId: string, id: string): Promise<OffreRestaurant | null>;
  creer(restaurantId: string, utilisateurId: string, valeurs: ValeursOffre, libelle: string): Promise<ResultatCreationOffre>;
  /** Pose la date d'arrêt si l'offre est à ce restaurant et pas encore arrêtée. */
  arreter(restaurantId: string, id: string): Promise<void>;
  duJour(restaurantId: string, jour: string): Promise<OffreDuJour[]>;
  deReservationsClient(utilisateurId: string, ids: string[]): Promise<OffreDeReservation[]>;
  deReservationsRestaurant(client: unknown, restaurantId: string, ids: string[]): Promise<OffreDeReservation[]>;
}

const FERMEES: ErreurApi = { code: "CONFLIT_ETAT", message: "Les offres sur créneau ne sont pas encore ouvertes." };
const INTROUVABLE: ErreurApi = { code: "INTROUVABLE", message: "Offre introuvable." };
const JOURS_HISTORIQUE = 30;
const refus = (erreur: ErreurApi) => ({ ok: false as const, erreur });
const jourDe = (d: Date) => d.toISOString().slice(0, 10);

export function traduireRefusOffre(r: Extract<ResultatCreationOffre, { ok: false }>): ErreurApi {
  switch (r.code) {
    case "DATE_PASSEE":
      return { code: "VALIDATION", message: "La date de début ne peut pas être passée." };
    case "POURCENTAGE_HORS_BORNES":
      return { code: "VALIDATION", message: `La remise doit être comprise entre ${r.min ?? 10} et ${r.max ?? 50} %.` };
    case "CHEVAUCHEMENT":
      return { code: "CONFLIT_ETAT", message: "Une autre offre active couvre déjà une partie de ces jours et de ces heures. Arrêtez-la ou choisissez une autre plage." };
    default:
      return { code: "ERREUR_SERVEUR", message: MESSAGE_BASE_INDISPONIBLE };
  }
}

export function creerServiceOffres(p: PortsOffres): Deps["offres"] {
  const ouvertes = () => p.ouvertes().catch(() => false);
  return {
    async duJour(restaurantId, jour) {
      const jourLu = jour === null ? jourDe(p.maintenant()) : lireJourReservation(jour);
      if (jourLu === null) return refus({ code: "VALIDATION", message: "Jour invalide. Utilisez le format AAAA-MM-JJ." });
      return { ok: true as const, jour: jourLu, offres: (await ouvertes()) ? await p.duJour(restaurantId, jourLu) : [] };
    },

    async lister(ctx: ContexteRestaurant) {
      if (!(await ouvertes())) return refus(FERMEES);
      const depuis = jourDe(new Date(p.maintenant().getTime() - JOURS_HISTORIQUE * 24 * 3600 * 1000));
      const [offres, bornes] = await Promise.all([p.lister(ctx.restaurantId, depuis), p.bornes()]);
      return { ok: true as const, offres, remiseMin: bornes.min, remiseMax: bornes.max };
    },

    async creer(ctx, valeurs) {
      if (!(await ouvertes())) return refus(FERMEES);
      const r = await p.creer(ctx.restaurantId, ctx.utilisateurId, valeurs, composerLibelleOffre(valeurs));
      if (!r.ok) return refus(traduireRefusOffre(r));
      const offre = await p.lire(ctx.restaurantId, r.id);
      return offre ? { ok: true as const, offre } : refus({ code: "ERREUR_SERVEUR", message: MESSAGE_BASE_INDISPONIBLE });
    },

    async arreter(ctx, id) {
      if (!(await ouvertes())) return refus(FERMEES);
      const actuelle = await p.lire(ctx.restaurantId, id);
      if (!actuelle) return refus(INTROUVABLE);
      // Déjà arrêtée : réponse stable, rien n'est écrit.
      if (actuelle.arretee) return { ok: true as const, offre: actuelle };
      await p.arreter(ctx.restaurantId, id);
      const relue = await p.lire(ctx.restaurantId, id);
      return relue ? { ok: true as const, offre: relue } : refus(INTROUVABLE);
    },

    async deReservationsClient(utilisateurId, ids) {
      return { ok: true as const, offres: await p.deReservationsClient(utilisateurId, ids) };
    },

    async deReservationsRestaurant(ctx, ids) {
      return { ok: true as const, offres: await p.deReservationsRestaurant(ctx.supabase, ctx.restaurantId, ids) };
    },
  };
}

// ---------- accès à la base ----------

const COLONNES_OFFRE = "id, type, libelle, pourcentage, portee, article_offert, jours, heure_debut_min, heure_fin_min, couverts_par_jour, personnes_min, debut_le, fin_le, arretee_le";
const LIMITE_OFFRES = 50;
type Ligne = Record<string, unknown>;

/** Une ligne douteuse est une panne (500), jamais une offre inventée ou tronquée. */
function versOffre(l: Ligne): OffreRestaurant {
  return lireOffreRestaurant({
    id: l.id,
    libelle: l.libelle,
    arretee: l.arretee_le !== null && l.arretee_le !== undefined,
    type: l.type,
    pourcentage: l.pourcentage ?? null,
    portee: l.portee ?? null,
    articleOffert: l.article_offert ?? null,
    jours: l.jours,
    heureDebutMin: l.heure_debut_min,
    heureFinMin: l.heure_fin_min,
    couvertsParJour: l.couverts_par_jour,
    personnesMin: l.personnes_min,
    debutLe: l.debut_le,
    finLe: l.fin_le,
  });
}

function versOffresDeReservations(lignes: Ligne[]): OffreDeReservation[] {
  return lignes.filter((l) => typeof l.offre_libelle === "string").map((l) => ({ reservationId: String(l.id), offre: l.offre_libelle as string }));
}

/** `admin()` rend le client du SERVEUR (clé de service) ; chaque requête filtre elle-même sur le restaurant (ou le compte) : la RLS ne protège pas ici. */
export function creerAccesOffres(d: { admin(): SupabaseClient }): Omit<PortsOffres, "maintenant"> {
  return {
    async ouvertes() {
      const { data, error } = await d.admin().from("fonctionnalites").select("active").eq("cle", "offres_creneau").maybeSingle();
      return !error && (data as Ligne | null)?.active === true;
    },
    async bornes() {
      const { data, error } = await d.admin().from("parametres_application").select("offre_remise_min_pct, offre_remise_max_pct").limit(1).maybeSingle();
      if (error || !data) throw new Error("OFFRES_INDISPONIBLES");
      const l = data as Ligne;
      return { min: Number(l.offre_remise_min_pct), max: Number(l.offre_remise_max_pct) };
    },
    async lister(restaurantId, depuis) {
      const { data, error } = await d.admin()
        .from("offres_creneau")
        .select(COLONNES_OFFRE)
        .eq("restaurant_id", restaurantId)
        .in("type", [...TYPES_OFFRE_LOT1])
        .gte("fin_le", depuis)
        .order("cree_le", { ascending: false })
        .order("id", { ascending: true })
        .limit(LIMITE_OFFRES);
      if (error) throw new Error("OFFRES_INDISPONIBLES");
      return ((data ?? []) as unknown as Ligne[]).map(versOffre);
    },
    async lire(restaurantId, id) {
      const { data, error } = await d.admin().from("offres_creneau").select(COLONNES_OFFRE).eq("id", id).eq("restaurant_id", restaurantId).in("type", [...TYPES_OFFRE_LOT1]).maybeSingle();
      if (error) throw new Error("OFFRES_INDISPONIBLES");
      return data ? versOffre(data as unknown as Ligne) : null;
    },
    async creer(restaurantId, utilisateurId, v, libelle) {
      const { data, error } = await d.admin().rpc("fn_creer_offre_creneau", {
        p_restaurant_id: restaurantId,
        p_user_id: utilisateurId,
        p_offre: {
          type: v.type, libelle, pourcentage: v.pourcentage, portee: v.portee, article_offert: v.articleOffert, jours: v.jours, heure_debut_min: v.heureDebutMin,
          heure_fin_min: v.heureFinMin, couverts_par_jour: v.couvertsParJour, personnes_min: v.personnesMin, debut_le: v.debutLe, fin_le: v.finLe, canal: "sur_place",
        },
      });
      if (error) throw new Error("OFFRES_INDISPONIBLES");
      const o = data as Ligne | null;
      if (o?.etat === "creee" && typeof o.id === "string") return { ok: true, id: o.id };
      if (o?.etat === "refus" && typeof o.code === "string") return { ok: false, code: o.code, min: typeof o.min === "number" ? o.min : undefined, max: typeof o.max === "number" ? o.max : undefined };
      throw new Error("OFFRE_ILLISIBLE");
    },
    async arreter(restaurantId, id) {
      const { error } = await d.admin().from("offres_creneau").update({ arretee_le: new Date().toISOString() }).eq("id", id).eq("restaurant_id", restaurantId).is("arretee_le", null);
      if (error) throw new Error("OFFRES_INDISPONIBLES");
    },
    async duJour(restaurantId, jour) {
      const { data, error } = await d.admin().rpc("fn_offres_du_jour", { p_restaurant_id: restaurantId, p_jour: jour });
      if (error) throw new Error("OFFRES_INDISPONIBLES");
      return ((data ?? []) as unknown as Ligne[])
        .filter((l) => (TYPES_OFFRE_LOT1 as readonly unknown[]).includes(l.type))
        .slice(0, LIMITE_OFFRES)
        .map((l) => ({
          id: String(l.id), type: l.type as OffreDuJour["type"], libelle: String(l.libelle), heureDebutMin: Number(l.heure_debut_min), heureFinMin: Number(l.heure_fin_min),
          personnesMin: Number(l.personnes_min), placesRestantes: Number(l.places_restantes),
        }));
    },
    async deReservationsClient(utilisateurId, ids) {
      const { data, error } = await d.admin().from("reservations_table").select("id, offre_libelle").eq("client_user_id", utilisateurId).in("id", ids).not("offre_libelle", "is", null).limit(ids.length);
      if (error) throw new Error("RESERVATIONS_INDISPONIBLES");
      return versOffresDeReservations((data ?? []) as unknown as Ligne[]);
    },
    async deReservationsRestaurant(client, restaurantId, ids) {
      // Client du JETON du membre (RLS appliquée) : la colonne `offre_libelle` lui est ouverte, jamais la commission.
      const { data, error } = await (client as SupabaseClient).from("reservations_table").select("id, offre_libelle").eq("restaurant_id", restaurantId).in("id", ids).not("offre_libelle", "is", null).limit(ids.length);
      if (error) throw new Error("RESERVATIONS_INDISPONIBLES");
      return versOffresDeReservations((data ?? []) as unknown as Ligne[]);
    },
  };
}
