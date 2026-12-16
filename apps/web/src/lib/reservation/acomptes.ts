import type { AcompteRestaurant, EtatAcompte, VueAcompteClient } from "../contracts/acomptes";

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

const LIBELLES_CLIENT: Record<EtatAcompte, string> = {
  non_requis: "Aucun acompte",
  attendu: "À payer",
  paye: "Payé",
  a_rembourser: "Remboursement en cours",
  rembourse: "Remboursé",
  conserve: "Gardé par le restaurant",
};

/** Libellé de l'acompte pour le CLIENT (lot 7b) : ses mots, pas ceux du restaurant. */
export function libelleEtatAcompteClient(etat: EtatAcompte): string {
  return LIBELLES_CLIENT[etat];
}

/** Le bouton de paiement de démonstration n'apparaît que si la base l'autorise (restaurant de démonstration) ET qu'un acompte est attendu. */
export function peutPayerEnSimulation(vue: VueAcompteClient): boolean {
  return vue.simulation && vue.acompte?.etat === "attendu";
}

/** Référence du transfert fait à la main (Orange Money, MTN MoMo) : obligatoire, 3 à 80 caractères, une seule ligne. La base revérifie. */
export function validerReferenceRemboursement(brute: string): { ok: true; valeur: string } | { ok: false; erreur: string } {
  const v = brute.trim();
  if (v.length < 3 || v.length > 80 || /[\u0000-\u001f\u007f]/.test(v)) {
    return { ok: false, erreur: "Indiquez la référence du transfert : 3 à 80 caractères, sur une seule ligne." };
  }
  return { ok: true, valeur: v };
}

const ORDRE: Record<EtatAcompte, number> = { a_rembourser: 0, attendu: 1, paye: 2, conserve: 3, rembourse: 4, non_requis: 5 };

export function ordreEtat(etat: EtatAcompte): number {
  return ORDRE[etat];
}
