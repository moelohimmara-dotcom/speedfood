// Choix des plats à l'avance, à la réservation d'une table (SF-PIVOT-003, lot 2, côté application). Logique PURE : l'écran ne fait qu'afficher. Le serveur reste juge : il relit les prix,
// refuse un plat épuisé ou d'un autre restaurant, et l'application n'envoie jamais un prix (identifiant, quantité, suppléments seulement). Les suppléments ne sont pas proposés ici : un plat
// part sans supplément (`optionIds` vide), comme sur le site quand rien n'est coché.
import type { PlatCataloguePublic } from '../../../../packages/shared/src/contracts/catalogue.ts';
import { LIGNES_PRECOMMANDE_MAX, type PlatDemande } from '../../../../packages/shared/src/contracts/precommande.ts';

/** Portions d'un même plat : 10 au plus à l'écran (même plafond que le site), le serveur accepte jusqu'à 20. */
export const QUANTITE_PAR_PLAT_MAX = 10;

const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PlatReservable { id: string; nom: string; prixGnf: number }
/** Identifiant du plat → nombre de portions (toujours de 1 à 10 : à zéro, la ligne n'existe plus). */
export type ChoixPlats = Readonly<Record<string, number>>;

/** Les plats que le client peut ajouter : disponibles seulement (ni épuisé, ni « à confirmer »), dans l'ordre du menu. */
export function platsReservables(plats: readonly PlatCataloguePublic[]): PlatReservable[] {
  return plats.filter(p => p.disponibilite === 'disponible' && REGEX_UUID.test(p.id)).map(p => ({ id: p.id.toLowerCase(), nom: p.nom, prixGnf: p.prixGnf }));
}

/** + ou − sur un plat. Retourne un NOUVEL objet. Un 21e plat différent est refusé ; un plat déjà choisi reste réglable. */
export function ajusterChoix(choix: ChoixPlats, id: string, delta: 1 | -1): ChoixPlats {
  const actuel = choix[id] ?? 0;
  if (actuel === 0 && delta > 0 && Object.keys(choix).length >= LIGNES_PRECOMMANDE_MAX) return choix;
  const suivant = Math.min(QUANTITE_PAR_PLAT_MAX, Math.max(0, actuel + delta));
  if (suivant === actuel) return choix;
  const copie: Record<string, number> = { ...choix };
  if (suivant === 0) delete copie[id]; else copie[id] = suivant;
  return copie;
}

/** Le corps `plats` de la demande : dans l'ordre du menu, sans suppléments, jamais de prix. Un plat qui n'est plus proposé est écarté. */
export function platsDemandes(choix: ChoixPlats, plats: readonly PlatReservable[]): PlatDemande[] {
  return plats.filter(p => (choix[p.id] ?? 0) > 0).map(p => ({ menuItemId: p.id, quantite: choix[p.id], optionIds: [] }));
}

/** « 11 000 GNF » : espace insécable entre les milliers, comme partout dans l'application. */
export function libellePrixGnf(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' GNF';
}

export function nombrePortions(choix: ChoixPlats): number {
  return Object.values(choix).reduce((somme, n) => somme + n, 0);
}

/** Total indicatif en francs guinéens (entiers) : le restaurant confirme les prix ; aucune remise ni frais ajoutés ici. */
export function totalChoixGnf(choix: ChoixPlats, plats: readonly PlatReservable[]): number {
  return plats.reduce((somme, p) => somme + p.prixGnf * (choix[p.id] ?? 0), 0);
}
