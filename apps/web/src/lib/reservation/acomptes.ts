import type { AcompteRestaurant, EtatAcompte } from "../contracts/acomptes";

/** Aides d'affichage des acomptes de réservation (SF-PIVOT-003, lot 7). Aucun calcul de montant ici : la base décide. */

const LIBELLES: Record<EtatAcompte, string> = {
  non_requis: "Aucun acompte",
  attendu: "Acompte attendu",
  paye: "Acompte payé",
  a_rembourser: "À rembourser au client",
  rembourse: "Remboursé",
  conserve: "Conservé (absence ou annulation tardive)",
};

export function libelleEtatAcompte(etat: EtatAcompte): string {
  return LIBELLES[etat];
}

/** Ce qui demande une action ou une attention : un acompte attendu, ou un remboursement à faire. */
export function aTraiter(liste: readonly Pick<AcompteRestaurant, "etat">[]): number {
  return liste.filter((a) => a.etat === "attendu" || a.etat === "a_rembourser").length;
}

const ORDRE: Record<EtatAcompte, number> = { a_rembourser: 0, attendu: 1, paye: 2, conserve: 3, rembourse: 4, non_requis: 5 };

export function ordreEtat(etat: EtatAcompte): number {
  return ORDRE[etat];
}
