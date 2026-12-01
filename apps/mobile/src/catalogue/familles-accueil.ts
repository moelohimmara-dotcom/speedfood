import { FAMILLES_PLATS, famillesDuMoment, normaliserPourFamille } from '../../../../packages/shared/src/menu/equivalences-plats.ts';
import type { CatalogueOffres } from '../../../../packages/shared/src/menu/offres-recherche.ts';

/** Photo de chaque famille : celle d'un vrai plat du catalogue (disponible, photographié) ; sans index chargé, l'initiale. */
export function famillesAvecPhotos(catalogue: CatalogueOffres | null, maintenant: Date): { cle: string; libelle: string; q: string; photo: string | null }[] {
  const photos = new Map<string, string>();
  if (catalogue) for (const a of catalogue.articles.values()) {
    if (!a.photo || a.disponibilite === 'epuise') continue;
    const n = normaliserPourFamille(a.nom);
    for (const f of FAMILLES_PLATS) if (!photos.has(f.cle) && f.motif.test(n)) photos.set(f.cle, a.photo);
  }
  return famillesDuMoment(FAMILLES_PLATS, maintenant).map(f => ({ cle: f.cle, libelle: f.libelle, q: f.q, photo: photos.get(f.cle) ?? null }));
}

