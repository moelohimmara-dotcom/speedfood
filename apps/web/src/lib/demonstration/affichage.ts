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

export function texteBandeauDemonstration(publies: number, demonstrations: number): string | null {
  if (demonstrations <= 0) return null;
  return demonstrations >= publies
    ? "Démonstration : les restaurants, les menus et les prix sont fictifs. Aucune commande n'est possible."
    : "Certaines fiches sont des démonstrations : la commande y est impossible.";
}
