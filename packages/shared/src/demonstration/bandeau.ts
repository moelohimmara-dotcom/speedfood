/** Annonce commune au site et à l'application tant que des fiches de démonstration sont publiées ; `null` sinon. */
export function texteBandeauDemonstration(publies: number, demonstrations: number, commandeOuverte = true): string | null {
  if (demonstrations <= 0) return null;
  return demonstrations >= publies
    ? "Démonstration : les restaurants, les menus et les prix sont fictifs. " + (commandeOuverte ? "Aucune commande n'est possible." : "Les réservations sont simulées : aucune table n'est réellement réservée.")
    : commandeOuverte
      ? "Certaines fiches sont des démonstrations : la commande y est impossible."
      : "Certaines fiches sont des démonstrations : la réservation y est simulée, aucune table n'est réellement réservée.";
}
