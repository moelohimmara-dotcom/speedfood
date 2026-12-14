// Ce que le public voit d'un restaurant de démonstration (`restaurants.donnees_demo`) : la fiche reste visible pour montrer le produit,
// mais rien ne s'y présente comme réel — ni avis, ni confirmation datée, ni commande. Règles pures, appliquées à la lecture : la base
// n'est pas modifiée, et un vrai restaurant n'est jamais touché.

export const MESSAGE_COMMANDE_DEMONSTRATION = "Ceci est un restaurant de démonstration : aucune commande n'est possible.";

export function notesPubliques(demonstration: boolean, somme: number, total: number): { somme: number; total: number } {
  return demonstration ? { somme: 0, total: 0 } : { somme, total };
}

export function confirmationPublique(demonstration: boolean, date: string | null): string | null {
  return demonstration ? null : date;
}

/** Une démonstration ne prend jamais de commandes : elle ne doit apparaître ni dans « Accepte les commandes » ni dans « Ouvert maintenant ». */
export function accepteCommandesPublic(demonstration: boolean, accepte: boolean, commandeOuverte = true): boolean {
  // Commande en ligne coupée : la notion de « commandes en pause » disparaît, seul « ouvert » compte.
  if (!commandeOuverte) return true;
  return !demonstration && accepte;
}

export { texteBandeauDemonstration } from "./bandeau";

/** Dit partout où l'on réserve chez une démonstration : personne ne doit se déplacer. */
export const MENTION_RESERVATION_SIMULEE = "Démonstration : la réservation est simulée et se confirme toute seule. Aucune table n'est réellement réservée, ne vous déplacez pas.";
