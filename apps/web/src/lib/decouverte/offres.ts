import "server-only";
import { cache } from "react";
import { creerClientPublic } from "@/lib/db/public";
import { lireTout } from "@/lib/db/lecture-complete";
import { etatDisponibilite } from "@/lib/disponibilite/etat";
import { prixAConfirmer } from "@/lib/menu/prix-confirmation";
import { lireLivraisonDesRestaurants } from "@/lib/site/livraison-lecture";
import { lireCatalogue } from "./recherche";
import { lireReglagesLivraison, type ReglagesLivraisonServeur } from "@/lib/livraison/lecture";
import { calculerFraisLivraison, distanceRouteEstimeeKm } from "@/lib/livraison/frais";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { preparerCatalogueOffres, type CatalogueOffres, type Point, type RepereLivraison } from "@/lib/menu/offres-recherche";

/** Quartier connu du site : repère de livraison et, s'il a des coordonnées, origine des distances (« du centre de Kipé »). */
export interface QuartierRepere { id: string; nom: string; communeId: string; communeNom: string; centre: Point | null }

export interface CatalogueOffresWeb { catalogue: CatalogueOffres; quartiers: QuartierRepere[]; maintenant: Date; erreur: boolean; livraison: ReglagesLivraisonServeur | null }

/**
 * Catalogue de la recherche par article, côté site : TOUT le catalogue publié (jamais filtré par quartier : un quartier n'est qu'un repère),
 * les zones de livraison déclarées et les quartiers avec leur centre. Mémorisé par requête.
 */
export const lireCatalogueOffres = cache(async (): Promise<CatalogueOffresWeb> => {
  const lu = await lireCatalogue({});
  const supabase = creerClientPublic();
  const [zones, quartiers, formats, livraison] = await Promise.all([
    lireLivraisonDesRestaurants(lu.restaurants.map((r) => r.id)),
    lireTout((de, a) => supabase.from("neighborhoods").select("id, nom, commune_id, latitude, longitude, actif, generique, communes(nom, latitude, longitude)").order("ordre").order("id").range(de, a)),
    // Formats lus seulement au nouveau design (seul à afficher prix habituel et signaux) : l'ancien n'a aucune requête de plus.
    nouveauDesignActif().then((design) => (design ? lireFormatsDesPlats(supabase) : new Map<string, { format: string; quantite: number | null }>())),
    // Barème illisible : aucun montant de livraison annoncé.
    lireReglagesLivraison().catch(() => null),
  ]);
  const articles = [...lu.platsParRestaurant.entries()].flatMap(([restaurantId, plats]) =>
    plats.map((p) => {
      const etat = etatDisponibilite({ disponible: p.disponible, confirmeLe: p.confirmeLe }, lu.fraicheurHeures, lu.maintenant);
      const prix = p.prixPromo !== null && p.prixPromo < p.prix ? p.prixPromo : p.prix;
      return {
        id: p.id, restaurantId, nom: p.nom, description: p.description ?? "", prixGnf: prix, prixNormalGnf: prix !== p.prix ? p.prix : null,
        disponibilite: etat.type === "disponible" ? ("disponible" as const) : etat.type === "epuise" ? ("epuise" as const) : ("a_confirmer" as const),
        confirmeLe: p.confirmeLe, photo: p.photoUrl ?? null, prixAConfirmer: prixAConfirmer(p.prixConfirmeLe ?? null, lu.maintenant, lu.prixFraicheurJours),
        format: formats.get(p.id)?.format ?? null, formatQuantite: formats.get(p.id)?.quantite ?? null,
      };
    })
  );
  const restaurants = lu.restaurants.map((r) => ({
    id: r.id, nom: r.nom, lieu: r.lieu, quartierId: r.quartierId || null, communeId: r.communeId || null,
    ouvert: r.ouvert, accepteCommandes: r.accepteCommandes, horaires: r.horaires, latitude: r.latitude, longitude: r.longitude,
    zones: (zones.get(r.id) ?? []).map((z) => ({ communeId: z.communeId, quartierId: z.quartierId })),
  }));
  const listeQuartiers: QuartierRepere[] = (quartiers.data ?? [])
    // Les « Centre de … » désignent une commune entière (hors Conakry) : la liste des repères garde les vrais quartiers, triés par nom.
    .filter((q) => q.actif !== false && q.commune_id && !q.generique)
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"))
    .map((q) => ({ id: q.id, nom: q.nom, communeId: q.commune_id as string, communeNom: (q.communes as { nom?: string } | null)?.nom ?? "", centre: point(q) ?? point(q.communes as Coordonnees | null) }));
  return { catalogue: preparerCatalogueOffres(articles, restaurants), quartiers: listeQuartiers, maintenant: lu.maintenant, erreur: lu.erreur || Boolean(quartiers.error), livraison };
});

/**
 * Formats déclarés des plats (lot C4b), lus à part et en TOLÉRANT : tant que la migration 20261205190000_formats_plats n'est pas
 * appliquée, la colonne manque, la lecture échoue et la carte reste vide (aucun prix habituel, aucun signal : jamais de comparaison sans format).
 */
async function lireFormatsDesPlats(supabase: ReturnType<typeof creerClientPublic>): Promise<Map<string, { format: string; quantite: number | null }>> {
  const carte = new Map<string, { format: string; quantite: number | null }>();
  try {
    const lu = await lireTout((de, a) =>
      supabase.from("menu_items").select("id, format, format_quantite").is("archive_le", null).not("format", "is", null).order("id").range(de, a)
    );
    if (lu.error || !lu.data) return carte;
    for (const ligne of lu.data as { id: string; format: string | null; format_quantite: number | null }[]) {
      if (typeof ligne.format === "string" && ligne.format) carte.set(ligne.id, { format: ligne.format, quantite: typeof ligne.format_quantite === "number" ? ligne.format_quantite : null });
    }
  } catch {
    return carte;
  }
  return carte;
}

type Coordonnees = { latitude: number | null; longitude: number | null };
const point = (c: Coordonnees | null | undefined): Point | null =>
  typeof c?.latitude === "number" && typeof c.longitude === "number" ? { latitude: c.latitude, longitude: c.longitude } : null;

export function repereDuQuartier(q: QuartierRepere | undefined, livraison: ReglagesLivraisonServeur | null): RepereLivraison | null {
  if (!q) return null;
  const centre = q.centre;
  const fraisVers: RepereLivraison["fraisVers"] = livraison?.fraisActifs && centre
    ? (restaurant, sousTotalGnf) => {
        const depart = point(restaurant as Coordonnees);
        if (!depart) return null;
        const f = calculerFraisLivraison(distanceRouteEstimeeKm(depart, centre), sousTotalGnf, livraison.reglages);
        return f.ok ? f.fraisGnf : f.raison === "hors_rayon" ? "hors_rayon" : null;
      }
    : undefined;
  return { quartierId: q.id, communeId: q.communeId, nom: q.nom, fraisVers };
}
