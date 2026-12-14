/** Annonce commune au site et à l'application tant que des fiches de démonstration sont publiées ; `null` sinon. */
export function texteBandeauDemonstration(publies: number, demonstrations: number): string | null {
  if (demonstrations <= 0) return null;
  return demonstrations >= publies
    ? "Démonstration : les restaurants, les menus et les prix sont fictifs. Aucune commande n'est possible."
    : "Certaines fiches sont des démonstrations : la commande y est impossible.";
}
