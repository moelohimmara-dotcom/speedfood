import { prixAConfirmer } from "../menu/prix-confirmation";
import { lirePlatsDemandes, type PlatDemande } from "../contracts/precommande";

/**
 * Précommande à la réservation (lot 2), règles d'affichage. La base reste seule juge (`fn_creer_reservation_avec_plats`) : ceci évite seulement de proposer
 * un plat qu'elle refuserait, et de montrer un total différent du sien.
 */
export interface PlatCarte {
  id: string;
  nom: string;
  /** Prix promo s'il existe, sans supplément. */
  prix: number;
  options: { id: string; nom: string; prix: number }[];
}

export function platsPrecommandables(
  plats: readonly { id: string; nom: string; prix: number; prix_promo: number | null; disponible: boolean; prix_confirme_le: string | null }[],
  options: readonly { id: string; menu_item_id: string; nom: string; prix: number }[],
  maintenant: Date,
  fraicheurJours: number,
): PlatCarte[] {
  return plats
    .filter((p) => p.disponible && !prixAConfirmer(p.prix_confirme_le, maintenant, fraicheurJours))
    .map((p) => ({ id: p.id, nom: p.nom, prix: p.prix_promo ?? p.prix, options: options.filter((o) => o.menu_item_id === p.id).map((o) => ({ id: o.id, nom: o.nom, prix: o.prix })) }));
}

export function totalSelection(carte: readonly PlatCarte[], selection: readonly PlatDemande[]): number {
  return selection.reduce((somme, ligne) => {
    const plat = carte.find((p) => p.id === ligne.menuItemId);
    if (!plat) return somme;
    const supplements = plat.options.filter((o) => ligne.optionIds.includes(o.id)).reduce((s, o) => s + o.prix, 0);
    return somme + (plat.prix + supplements) * ligne.quantite;
  }, 0);
}

/** Champ « plats » du formulaire : vide = table seule ; `null` = illisible (jamais envoyé tel quel). */
export function lireSelection(brut: string): PlatDemande[] | null {
  if (brut === "") return [];
  try {
    const v: unknown = JSON.parse(brut);
    return Array.isArray(v) && v.length === 0 ? [] : lirePlatsDemandes(v);
  } catch {
    return null;
  }
}
