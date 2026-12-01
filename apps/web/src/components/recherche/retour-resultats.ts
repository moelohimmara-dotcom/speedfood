/**
 * SF-04 (registre du 30/11/2026) : depuis une offre de la recherche, la fiche du restaurant propose « Retour aux résultats », qui revient en arrière
 * (requête, tri, filtres et défilement restitués par le navigateur), au lieu du seul « Retour aux restaurants ». Tout se passe dans le navigateur :
 * aucun calcul serveur en plus. Fonctions pures (testables seules).
 */
export const CLE_RETOUR_RESULTATS = "sf_retour_resultats";
/** Au-delà, l'entrée ne vaut plus : la personne a sans doute navigué ailleurs entre-temps. */
export const DUREE_RETOUR_RESULTATS_MS = 30 * 60 * 1000;

export interface MemoireRetour {
  /** Adresse de la recherche (chemin + paramètres), pour mémoire. */
  url: string;
  /** Restaurant de l'offre touchée : le bouton n'apparaît que sur SA fiche. */
  restaurant: string;
  t: number;
}

/** Identifiant du restaurant d'un lien d'offre (`/restaurants/<id>#plat-…`), sinon `null`. */
export function restaurantDuLien(href: string | null | undefined): string | null {
  const m = /^\/restaurants\/([0-9a-f-]{8,})(?:[?#]|$)/i.exec(href ?? "");
  return m ? m[1] : null;
}

/** Vrai si la fiche ouverte vient bien d'une offre de la recherche, il y a peu. */
export function retourDisponible(brut: string | null | undefined, restaurantId: string, maintenant: number): boolean {
  if (!brut) return false;
  try {
    const m = JSON.parse(brut) as Partial<MemoireRetour>;
    return (
      m.restaurant === restaurantId &&
      typeof m.t === "number" &&
      maintenant - m.t >= 0 &&
      maintenant - m.t < DUREE_RETOUR_RESULTATS_MS &&
      typeof m.url === "string" &&
      m.url.startsWith("/recherche")
    );
  } catch {
    return false;
  }
}
