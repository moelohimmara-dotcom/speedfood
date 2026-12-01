import { FAMILLES_PLATS, famillesDuMoment, momentDeLaJournee, normaliserPourFamille } from '../../../../packages/shared/src/menu/equivalences-plats.ts';
import { ordonnerParBandit, type StatBras } from '../../../../packages/shared/src/menu/apprentissage.ts';
import type { CatalogueOffres } from '../../../../packages/shared/src/menu/offres-recherche.ts';

/**
 * Photo de chaque famille : celle d'un vrai plat du catalogue (disponible, photographié) ; sans index chargé, l'initiale.
 * Lot 3 : à l'intérieur des familles du moment (puis des autres), l'exploration (Thompson) réordonne selon ce que les clients touchent vraiment,
 * comme sur le site. Sans assez d'affichages mesurés, l'ordre reste celui du moment.
 */
export function famillesAvecPhotos(catalogue: CatalogueOffres | null, maintenant: Date, stats: ReadonlyMap<string, StatBras> = new Map(), alea: () => number = Math.random): { cle: string; libelle: string; q: string; photo: string | null }[] {
  const photos = new Map<string, string>();
  if (catalogue) for (const a of catalogue.articles.values()) {
    if (!a.photo || a.disponibilite === 'epuise') continue;
    const n = normaliserPourFamille(a.nom);
    for (const f of FAMILLES_PLATS) if (!photos.has(f.cle) && f.motif.test(n)) photos.set(f.cle, a.photo);
  }
  const moment = momentDeLaJournee(maintenant);
  return ordonnerParBandit(famillesDuMoment(FAMILLES_PLATS, maintenant), f => f.cle, stats, alea, f => (f.moments.includes(moment) ? 0 : 1))
    .map(f => ({ cle: f.cle, libelle: f.libelle, q: f.q, photo: photos.get(f.cle) ?? null }));
}
