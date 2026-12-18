// Choix des plats à l'avance, à la réservation d'une table (SF-PIVOT-003, lot 2, côté application). Logique PURE : l'écran ne fait qu'afficher. Le serveur reste juge : il relit les prix,
// refuse un plat épuisé ou d'un autre restaurant, et l'application n'envoie jamais un prix (identifiant, quantité, suppléments seulement). Les suppléments cochés pour un plat valent pour
// TOUTES ses portions (une seule ligne par plat dans la demande) ; rien de coché : `optionIds` vide, comme sur le site.
import type { OptionPlatPublic, PlatCataloguePublic } from '../../../../packages/shared/src/contracts/catalogue.ts';
import { LIGNES_PRECOMMANDE_MAX, OPTIONS_PAR_PLAT_MAX, type PlatDemande } from '../../../../packages/shared/src/contracts/precommande.ts';

/** Portions d'un même plat : 10 au plus à l'écran (même plafond que le site), le serveur accepte jusqu'à 20. */
export const QUANTITE_PAR_PLAT_MAX = 10;

const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PlatReservable { id: string; nom: string; prixGnf: number; options?: readonly OptionPlatPublic[] }
/** Identifiant du plat → nombre de portions (toujours de 1 à 10 : à zéro, la ligne n'existe plus). */
export type ChoixPlats = Readonly<Record<string, number>>;
/** Identifiant du plat → identifiants des suppléments cochés (jamais une liste vide : décoché, l'entrée disparaît). */
export type SupplementsChoisis = Readonly<Record<string, readonly string[]>>;

/** Les plats que le client peut ajouter : disponibles seulement (ni épuisé, ni « à confirmer »), dans l'ordre du menu, avec leurs suppléments à l'identifiant valide. */
export function platsReservables(plats: readonly PlatCataloguePublic[]): PlatReservable[] {
  return plats.filter(p => p.disponibilite === 'disponible' && REGEX_UUID.test(p.id)).map(p => {
    const options = (p.options ?? []).filter(o => REGEX_UUID.test(o.id)).map(o => ({ ...o, id: o.id.toLowerCase() }));
    return { id: p.id.toLowerCase(), nom: p.nom, prixGnf: p.prixGnf, ...(options.length > 0 ? { options } : {}) };
  });
}

/** Coche ou décoche un supplément d'un plat. Un supplément inconnu de ce plat est refusé, 10 au plus. Retourne un NOUVEL objet (ou le même si rien ne change). */
export function basculerSupplement(supplements: SupplementsChoisis, plat: PlatReservable, optionId: string): SupplementsChoisis {
  if (!(plat.options ?? []).some(o => o.id === optionId)) return supplements;
  const actuels = supplements[plat.id] ?? [];
  const copie: Record<string, readonly string[]> = { ...supplements };
  if (actuels.includes(optionId)) {
    const reste = actuels.filter(id => id !== optionId);
    if (reste.length === 0) delete copie[plat.id]; else copie[plat.id] = reste;
    return copie;
  }
  if (actuels.length >= OPTIONS_PAR_PLAT_MAX) return supplements;
  copie[plat.id] = [...actuels, optionId];
  return copie;
}

/** Les suppléments cochés d'un plat, dans l'ordre du menu (jamais dans l'ordre des clics) ; un identifiant qui n'est plus au menu est écarté. */
function optionsCochees(plat: PlatReservable, cochees: readonly string[]): OptionPlatPublic[] {
  return (plat.options ?? []).filter(o => cochees.includes(o.id));
}

/** « Piment, Alloco » : les noms des suppléments cochés, pour le récapitulatif. Vide si aucun. */
export function libelleSupplements(plat: PlatReservable, cochees: readonly string[]): string {
  return optionsCochees(plat, cochees).map(o => o.nom).join(', ');
}

/** Prix d'une portion, suppléments compris, en francs guinéens entiers. */
export function prixPortionGnf(plat: PlatReservable, cochees: readonly string[]): number {
  return optionsCochees(plat, cochees).reduce((somme, o) => somme + o.prixGnf, plat.prixGnf);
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

/** Le corps `plats` de la demande : dans l'ordre du menu, avec les suppléments cochés (identifiants seulement), jamais de prix. Un plat qui n'est plus proposé est écarté. */
export function platsDemandes(choix: ChoixPlats, plats: readonly PlatReservable[], supplements: SupplementsChoisis = {}): PlatDemande[] {
  return plats.filter(p => (choix[p.id] ?? 0) > 0).map(p => ({ menuItemId: p.id, quantite: choix[p.id], optionIds: optionsCochees(p, supplements[p.id] ?? []).map(o => o.id) }));
}

/** « 11 000 GNF » : espace insécable entre les milliers, comme partout dans l'application. */
export function libellePrixGnf(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' GNF';
}

export function nombrePortions(choix: ChoixPlats): number {
  return Object.values(choix).reduce((somme, n) => somme + n, 0);
}

/** Total indicatif en francs guinéens (entiers) : le restaurant confirme les prix ; aucune remise ni frais ajoutés ici. */
export function totalChoixGnf(choix: ChoixPlats, plats: readonly PlatReservable[], supplements: SupplementsChoisis = {}): number {
  return plats.reduce((somme, p) => somme + prixPortionGnf(p, supplements[p.id] ?? []) * (choix[p.id] ?? 0), 0);
}
