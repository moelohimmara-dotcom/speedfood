import "server-only";
import { cache } from "react";
import { creerClientPublic } from "@/lib/db/public";
import { lireTout } from "@/lib/db/lecture-complete";
import { etatDisponibilite } from "@/lib/disponibilite/etat";
import { lireLivraisonDesRestaurants } from "@/lib/site/livraison-lecture";
import { lireCatalogue } from "./recherche";
import { preparerCatalogueOffres, type CatalogueOffres, type Point, type RepereLivraison } from "@/lib/menu/offres-recherche";

/** Quartier connu du site : repère de livraison et, s'il a des coordonnées, origine des distances (« du centre de Kipé »). */
export interface QuartierRepere { id: string; nom: string; communeId: string; communeNom: string; centre: Point | null }

export interface CatalogueOffresWeb { catalogue: CatalogueOffres; quartiers: QuartierRepere[]; maintenant: Date; erreur: boolean }

/**
 * Catalogue de la recherche par article, côté site : TOUT le catalogue publié (jamais filtré par quartier : un quartier n'est qu'un repère),
 * les zones de livraison déclarées et les quartiers avec leur centre. Mémorisé par requête.
 */
export const lireCatalogueOffres = cache(async (): Promise<CatalogueOffresWeb> => {
  const lu = await lireCatalogue({});
  const supabase = creerClientPublic();
  const [zones, quartiers] = await Promise.all([
    lireLivraisonDesRestaurants(lu.restaurants.map((r) => r.id)),
    lireTout((de, a) => supabase.from("neighborhoods").select("id, nom, commune_id, latitude, longitude, actif, generique, communes(nom)").order("ordre").order("id").range(de, a)),
  ]);
  const articles = [...lu.platsParRestaurant.entries()].flatMap(([restaurantId, plats]) =>
    plats.map((p) => {
      const etat = etatDisponibilite({ disponible: p.disponible, confirmeLe: p.confirmeLe }, lu.fraicheurHeures, lu.maintenant);
      const prix = p.prixPromo !== null && p.prixPromo < p.prix ? p.prixPromo : p.prix;
      return {
        id: p.id, restaurantId, nom: p.nom, description: p.description ?? "", prixGnf: prix,
        disponibilite: etat.type === "disponible" ? ("disponible" as const) : etat.type === "epuise" ? ("epuise" as const) : ("a_confirmer" as const),
        confirmeLe: p.confirmeLe, photo: p.photoUrl ?? null,
      };
    })
  );
  const restaurants = lu.restaurants.map((r) => ({
    id: r.id, nom: r.nom, lieu: r.lieu, quartierId: r.quartierId || null, communeId: r.communeId || null,
    ouvert: r.ouvert, accepteCommandes: r.accepteCommandes, horaires: r.horaires, latitude: r.latitude, longitude: r.longitude,
    zones: (zones.get(r.id) ?? []).map((z) => ({ communeId: z.communeId, quartierId: z.quartierId, fraisGnf: z.fraisGnf })),
  }));
  const listeQuartiers: QuartierRepere[] = (quartiers.data ?? [])
    // Les « Centre de … » désignent une commune entière (hors Conakry) : la liste des repères garde les vrais quartiers, triés par nom.
    .filter((q) => q.actif !== false && q.commune_id && !q.generique)
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"))
    .map((q) => ({ id: q.id, nom: q.nom, communeId: q.commune_id as string, communeNom: (q.communes as { nom?: string } | null)?.nom ?? "", centre: typeof q.latitude === "number" && typeof q.longitude === "number" ? { latitude: q.latitude, longitude: q.longitude } : null }));
  return { catalogue: preparerCatalogueOffres(articles, restaurants), quartiers: listeQuartiers, maintenant: lu.maintenant, erreur: lu.erreur || Boolean(quartiers.error) };
});

export function repereDuQuartier(q: QuartierRepere | undefined): RepereLivraison | null {
  return q ? { quartierId: q.id, communeId: q.communeId, nom: q.nom } : null;
}
