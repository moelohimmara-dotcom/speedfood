/**
 * Photos de l'accueil (lot H2) : couverture d'une adresse et tuile d'une catégorie, tirées des vraies photos de plats.
 * Les images générées et les boissons, desserts et à-côtés (règle de la recherche) sont écartés ; puis le plat disponible le plus cher.
 * Pur et testé (scripts/tests/photos-accueil.test.mts).
 */
import { estImageIllustrative } from "../menu/image-illustrative";
import { estRepas } from "../menu/offres-recherche";
import { categorieDePlats, type CleCategoriePlats } from "./categories-plats";

type Plat = { nom: string; prix: number; disponible: boolean; photoUrl?: string | null };

export const vraiePhoto = (url: string | null | undefined): string | null => (url && !estImageIllustrative(url) ? url : null);

export function photoDePlat(plats: readonly Plat[], dejaPrises: ReadonlySet<string> = new Set()): string | null {
  let choisi: { prix: number; url: string } | null = null;
  for (const p of plats) {
    const url = p.disponible && estRepas(p.nom) ? vraiePhoto(p.photoUrl) : null;
    if (url && !dejaPrises.has(url) && (!choisi || p.prix > choisi.prix)) choisi = { prix: p.prix, url };
  }
  return choisi?.url ?? null;
}

/** Une photo par catégorie, jamais la même deux fois. */
export function photosDeCategories(
  cles: readonly CleCategoriePlats[], restaurants: readonly { id: string; categorie: string }[], plats: ReadonlyMap<string, readonly Plat[]>,
): Map<CleCategoriePlats, string> {
  const photos = new Map<CleCategoriePlats, string>();
  const prises = new Set<string>();
  for (const cle of cles) {
    const url = photoDePlat(restaurants.filter((r) => categorieDePlats(r.categorie) === cle).flatMap((r) => plats.get(r.id) ?? []), prises);
    if (url) { photos.set(cle, url); prises.add(url); }
  }
  return photos;
}
