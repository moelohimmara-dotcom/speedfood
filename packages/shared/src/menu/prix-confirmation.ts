/**
 * Reconfirmation des prix (décision du 05/12/2026) : un prix non reconfirmé depuis 7 jours s'affiche « à confirmer ».
 *
 * La date vient de `menu_items.prix_confirme_le` (posée par la base) et le seuil de `parametres_application.prix_fraicheur_jours`
 * (réglable) ; cette constante n'est que le repli. Seuls l'établissement ou l'équipe reconfirment un prix, jamais une commande.
 * Distinct de la fraîcheur de disponibilité (6 h, `disponibilite/etat.ts`).
 */
export const PRIX_FRAICHEUR_JOURS_DEFAUT = 7;

const MS_PAR_JOUR = 86_400_000;

/** Vrai si le prix doit être reconfirmé : jamais confirmé, date illisible, ou confirmé il y a plus de `jours` jours. */
export function prixAConfirmer(confirmeLe: string | null, maintenant: Date, jours: number = PRIX_FRAICHEUR_JOURS_DEFAUT): boolean {
  if (!confirmeLe) return true;
  const date = new Date(confirmeLe);
  if (Number.isNaN(date.getTime())) return true;
  // Une date dans le futur (décalage d'horloge) compte comme « maintenant ».
  const ageMs = Math.max(0, maintenant.getTime() - date.getTime());
  return ageMs > jours * MS_PAR_JOUR;
}
