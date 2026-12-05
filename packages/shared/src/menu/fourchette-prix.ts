/**
 * Fourchette de prix d'une recherche (lot C4, comparateur au nouveau design) : du moins cher au plus cher, sur les seules offres du plat
 * demandé (ni plat voisin, ni suggestion plus large), avec le nombre de prix et d'adresses. C'est un constat, pas un jugement : aucun
 * « prix habituel » ni « bon prix » n'est calculé ici, tant que les formats de plats (demi, entier…) ne sont pas connus.
 */
export interface OffrePourFourchette {
  niveau: "exact" | "proche" | "similaire";
  voisin?: boolean;
  article: { prixGnf: number };
  restaurant: { id: string };
}

export interface FourchettePrix {
  minGnf: number;
  maxGnf: number;
  nbPrix: number;
  nbAdresses: number;
}

/** `null` sans aucune offre du plat demandé avec un prix valable. */
export function fourchettePrix(offres: readonly OffrePourFourchette[]): FourchettePrix | null {
  const retenues = offres.filter((o) => o.niveau !== "similaire" && !o.voisin && Number.isSafeInteger(o.article.prixGnf) && o.article.prixGnf > 0);
  if (retenues.length === 0) return null;
  const prix = retenues.map((o) => o.article.prixGnf);
  return { minGnf: Math.min(...prix), maxGnf: Math.max(...prix), nbPrix: prix.length, nbAdresses: new Set(retenues.map((o) => o.restaurant.id)).size };
}
