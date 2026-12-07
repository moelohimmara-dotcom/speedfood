/** Seuil d'affichage : au-delà, on n'écrit rien (la capacité du restaurant n'est jamais révélée). */
export const SEUIL_PLUS_QUE = 6;

/** « Complet », « Plus que 4 places », ou `null` quand il reste largement de la place. `libres` : couverts libres au créneau. */
export function libellePlaces(libres: number): string | null {
  if (libres <= 0) return "Complet";
  if (libres <= SEUIL_PLUS_QUE) return `Plus que ${libres} place${libres > 1 ? "s" : ""}`;
  return null;
}

/** Le créneau accepte-t-il un groupe de `nb` personnes ? */
export function placesSuffisantes(libres: number, nb: number): boolean {
  return libres >= nb;
}
