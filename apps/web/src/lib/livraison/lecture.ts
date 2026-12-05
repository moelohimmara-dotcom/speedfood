import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { creerClientAdmin } from "@/lib/db/admin";
import { MESSAGE_ZONE_NON_DESSERVIE, livraisonVersZoneAutorisee } from "@/lib/commande/regles-commande";
import { livreurUtilisableProche, modeEffectifLivraison } from "./garde-fou-speedfood";
import {
  REGLAGES_PAR_DEFAUT,
  calculerFraisLivraison,
  distanceRouteEstimeeKm,
  dureeEstimeeMinutes,
  libelleFrais,
  pointValide,
  rayonEffectifKm,
  zonesValides,
  type Point,
  type ReglagesLivraison,
  type ZoneTarif,
} from "./frais";

/**
 * Lecture serveur des réglages de livraison et estimation des frais d'une commande (voir docs/LIVRAISON.md).
 * Clé de service : ces tables ne sont pas lisibles par le navigateur. Les types générés ne connaissent pas encore
 * les nouvelles colonnes, d'où le client sans typage de tables.
 */

export function clientLivraison(): SupabaseClient {
  return creerClientAdmin() as unknown as SupabaseClient;
}

export interface ReglagesLivraisonServeur {
  /** Calcul automatique des frais actif ? Sinon les frais restent « à convenir » (0 GNF) comme avant. */
  fraisActifs: boolean;
  reglages: ReglagesLivraison;
  vitesseMoyenneKmh: number;
  delaiOffreSecondes: number;
}

const DEFAUTS: ReglagesLivraisonServeur = {
  fraisActifs: false,
  reglages: REGLAGES_PAR_DEFAUT,
  vitesseMoyenneKmh: 20,
  delaiOffreSecondes: 45,
};

export interface TarifZones {
  mode: "zones" | "distance";
  zones: ZoneTarif[];
}

/**
 * Tarif par zone (lot C1, 05/12/2026), lu à part : tant que la migration 20261205180300 n'est pas appliquée, les colonnes
 * manquent (`null`) et le calcul reste à la distance, comme avant, au lieu d'éteindre tout le calcul des frais.
 */
export async function lireTarifZones(db: SupabaseClient = clientLivraison()): Promise<TarifZones | null> {
  const { data, error } = await db
    .from("parametres_livraison")
    .select("tarif_mode, zone1_jusqu_km, zone1_gnf, zone2_jusqu_km, zone2_gnf, zone3_jusqu_km, zone3_gnf, zone4_jusqu_km, zone4_gnf")
    .eq("id", true)
    .maybeSingle();
  if (error || !data) return null;
  return {
    mode: data.tarif_mode === "zones" ? "zones" : "distance",
    zones: [
      { jusquKm: Number(data.zone1_jusqu_km), fraisGnf: Number(data.zone1_gnf) },
      { jusquKm: Number(data.zone2_jusqu_km), fraisGnf: Number(data.zone2_gnf) },
      { jusquKm: Number(data.zone3_jusqu_km), fraisGnf: Number(data.zone3_gnf) },
      { jusquKm: Number(data.zone4_jusqu_km), fraisGnf: Number(data.zone4_gnf) },
    ],
  };
}

export async function lireReglagesLivraison(db: SupabaseClient = clientLivraison()): Promise<ReglagesLivraisonServeur> {
  const { data, error } = await db
    .from("parametres_livraison")
    .select("frais_actifs, base_gnf, prix_km_gnf, minimum_gnf, gratuit_des_gnf, rayon_max_km, arrondi_gnf, vitesse_moyenne_kmh, delai_offre_secondes")
    .eq("id", true)
    .maybeSingle();
  // Table absente (migration pas encore appliquée) ou illisible : le calcul reste éteint, la commande se passe comme avant.
  if (error || !data) return DEFAUTS;
  const tarif = await lireTarifZones(db);
  // Zones illisibles ou incohérentes : calcul à la distance, jamais un prix de zone inventé.
  const zones = tarif && tarif.mode === "zones" && zonesValides(tarif.zones) ? tarif.zones : null;
  return {
    fraisActifs: data.frais_actifs === true,
    reglages: {
      baseGnf: data.base_gnf,
      prixKmGnf: data.prix_km_gnf,
      minimumGnf: data.minimum_gnf,
      gratuitDesGnf: data.gratuit_des_gnf,
      rayonMaxKm: Number(data.rayon_max_km),
      arrondiGnf: data.arrondi_gnf,
      zones,
    },
    vitesseMoyenneKmh: data.vitesse_moyenne_kmh,
    delaiOffreSecondes: data.delai_offre_secondes,
  };
}

/** Destination demandée par le client : un point partagé, ou un quartier (son centre). Jamais d'adresse libre géocodée ici. */
export interface DestinationLivraison {
  latitude?: number;
  longitude?: number;
  quartierId?: string;
}

export type EstimationLivraison =
  | { statut: "non_calcule" }
  | { statut: "ok"; fraisGnf: number; distanceKm: number; gratuite: boolean; dureeMinutes: number; arrivee: Point; libelle: string }
  | { statut: "erreur"; code: "pas_de_livraison" | "hors_rayon" | "destination_inconnue" | "depart_inconnu" | "zone_non_desservie"; message: string };

interface LignePoint {
  latitude: number | null;
  longitude: number | null;
}

function pointDe(ligne: LignePoint | null | undefined): Point | null {
  if (!ligne || ligne.latitude === null || ligne.longitude === null) return null;
  const p = { latitude: Number(ligne.latitude), longitude: Number(ligne.longitude) };
  return pointValide(p) ? p : null;
}

/** Centre d'un quartier ; à défaut, centre de sa commune. */
/** Le restaurant livre-t-il ce quartier ? Lecture des zones déclarées et de la commune du quartier. Lecture en panne : `null` (on ne bloque pas sur une panne). */
async function zoneAutorisee(db: SupabaseClient, restaurantId: string, quartierId: string): Promise<{ autorisee: boolean | null; nomQuartier: string | null }> {
  const [zones, quartier] = await Promise.all([
    db.from("restaurant_zones_desservies").select("commune_id, neighborhood_id").eq("restaurant_id", restaurantId).limit(500),
    db.from("neighborhoods").select("nom, commune_id").eq("id", quartierId).maybeSingle(),
  ]);
  if (zones.error || quartier.error || !quartier.data) return { autorisee: null, nomQuartier: null };
  if ((zones.data ?? []).length === 0) return { autorisee: null, nomQuartier: null };
  const lignes = ((zones.data ?? []) as { commune_id: string | null; neighborhood_id: string | null }[]).map((z) => ({ communeId: z.commune_id, quartierId: z.neighborhood_id }));
  const q = quartier.data as { nom: string; commune_id: string | null };
  return { autorisee: livraisonVersZoneAutorisee(lignes, { quartierId, communeId: q.commune_id }), nomQuartier: q.nom };
}

export async function pointDuQuartier(db: SupabaseClient, quartierId: string): Promise<Point | null> {
  const { data: quartier } = await db.from("neighborhoods").select("latitude, longitude, commune_id").eq("id", quartierId).maybeSingle();
  if (!quartier) return null;
  const direct = pointDe(quartier);
  if (direct) return direct;
  if (!quartier.commune_id) return null;
  const { data: commune } = await db.from("communes").select("latitude, longitude").eq("id", quartier.commune_id).maybeSingle();
  return pointDe(commune);
}

/**
 * Garde-fou « Livreur Speedfood » (docs/LIVRAISON-LIVREURS-V2.md §8) : existe-t-il un livreur actif, réel, récent, dans le rayon du point ?
 * Lecture bornée (500 fiches actives au plus) : largement au-dessus du pilote ; à revoir avec le volume.
 */
export async function speedfoodPossible(db: SupabaseClient, point: Point | null, restaurantDemo: boolean): Promise<boolean> {
  if (!point) return false;
  // Les fiches simulées sont écartées par la règle elle-même (sauf restaurant de démonstration), pas par la requête.
  const { data } = await db.from("livreurs").select("cycle, simule, latitude, longitude, position_le").eq("cycle", "actif").is("restaurant_id", null).not("latitude", "is", null).limit(500);
  const livreurs = ((data ?? []) as Array<{ cycle: string; simule: boolean; latitude: number | null; longitude: number | null; position_le: string | null }>).map((l) => ({
    cycle: l.cycle,
    simule: l.simule,
    latitude: l.latitude,
    longitude: l.longitude,
    positionLe: l.position_le,
  }));
  return livreurUtilisableProche(point, livreurs, new Date(), { restaurantDemo });
}

/**
 * Départ : la position du restaurant ; à défaut, le centre de son quartier. `mode` est le mode EFFECTIF : un restaurant configuré
 * « speedfood » sans livreur utilisable près de lui retombe sur « propre » pour les nouvelles commandes (`repli` vrai).
 */
export async function pointDuRestaurant(db: SupabaseClient, restaurantId: string): Promise<{ point: Point | null; mode: string; repli: boolean }> {
  const { data } = await db.from("restaurants").select("latitude, longitude, quartier_id, donnees_demo").eq("id", restaurantId).maybeSingle();
  if (!data) return { point: null, mode: "aucune", repli: false };
  // Mode de livraison lu à part : tant que la colonne n'existe pas (migration non appliquée), le restaurant garde
  // le comportement d'avant (« propre » : il livre lui-même) au lieu de se voir refuser la livraison.
  const { data: reglage, error } = await db.from("restaurants").select("livraison_mode").eq("id", restaurantId).maybeSingle();
  const configure = !error && reglage?.livraison_mode ? String(reglage.livraison_mode) : "propre";
  const direct = pointDe(data);
  const point = direct ?? (data.quartier_id ? await pointDuQuartier(db, data.quartier_id) : null);
  // Une lecture de plus seulement pour les restaurants qui ont choisi « speedfood ».
  const possible = configure === "speedfood" ? await speedfoodPossible(db, point, data.donnees_demo === true) : true;
  const { mode, repli } = modeEffectifLivraison(configure, possible);
  return { point, mode, repli };
}

/**
 * Estimation de la livraison d'une commande : distance (route estimée), frais, durée. Tout vient du serveur.
 * `non_calcule` : l'interrupteur du calcul est éteint, les frais restent à convenir (comportement d'avant).
 */
export async function estimerLivraison(
  restaurantId: string,
  destination: DestinationLivraison | null,
  sousTotalGnf: number,
  db: SupabaseClient = clientLivraison()
): Promise<EstimationLivraison> {
  const [parametres, depart] = await Promise.all([lireReglagesLivraison(db), pointDuRestaurant(db, restaurantId)]);
  if (depart.mode === "aucune") {
    return { statut: "erreur", code: "pas_de_livraison", message: "Ce restaurant ne livre pas : choisissez « À emporter »." };
  }
  // Règle du 29/11/2026, inspirée d'Uber Eats et Deliveroo et adaptée à la phase pilote en Guinée :
  //  - livreurs Speedfood : seule la distance compte (rayon de la console, ci-dessous) ;
  //  - restaurant qui livre lui-même ET qui a déclaré ses zones : livraison seulement vers ces zones (quartier, ou sa commune entière) ;
  //  - restaurant qui livre lui-même SANS zone déclarée : la distance s'applique (pas de blocage pendant le pilote ; l'affichage dit « Livraison à confirmer »).
  // Vérifiée même frais éteints. Destination donnée par la seule position (sans quartier) : la règle de distance décide.
  if (destination?.quartierId && depart.mode === "propre") {
    const zone = await zoneAutorisee(db, restaurantId, destination.quartierId);
    if (zone.autorisee === false) return { statut: "erreur", code: "zone_non_desservie", message: MESSAGE_ZONE_NON_DESSERVIE(zone.nomQuartier) };
  }
  if (!parametres.fraisActifs) return { statut: "non_calcule" };

  if (!depart.point) {
    return { statut: "erreur", code: "depart_inconnu", message: "La position du restaurant n'est pas encore connue : la livraison est momentanément indisponible." };
  }

  let arrivee: Point | null = null;
  if (destination && destination.latitude !== undefined && destination.longitude !== undefined) {
    const p = { latitude: destination.latitude, longitude: destination.longitude };
    arrivee = pointValide(p) ? p : null;
  } else if (destination?.quartierId) {
    arrivee = await pointDuQuartier(db, destination.quartierId);
  }
  if (!arrivee) {
    return { statut: "erreur", code: "destination_inconnue", message: "Indiquez votre quartier ou partagez votre position pour calculer la livraison." };
  }

  const distanceKm = distanceRouteEstimeeKm(depart.point, arrivee);
  const frais = calculerFraisLivraison(distanceKm, sousTotalGnf, parametres.reglages);
  if (!frais.ok) {
    if (frais.raison === "hors_rayon") {
      return {
        statut: "erreur",
        code: "hors_rayon",
        message: `Ce restaurant livre jusqu'à ${rayonEffectifKm(parametres.reglages).toLocaleString("fr-FR")} km : votre adresse est trop éloignée (environ ${frais.distanceKm.toLocaleString("fr-FR")} km).`,
      };
    }
    return { statut: "erreur", code: "depart_inconnu", message: "Le calcul de la livraison est momentanément indisponible." };
  }
  return {
    statut: "ok",
    fraisGnf: frais.fraisGnf,
    distanceKm: frais.distanceKm,
    gratuite: frais.gratuite,
    dureeMinutes: dureeEstimeeMinutes(frais.distanceKm, parametres.vitesseMoyenneKmh),
    arrivee,
    libelle: libelleFrais(frais),
  };
}
