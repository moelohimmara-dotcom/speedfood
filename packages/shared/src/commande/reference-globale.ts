/**
 * Référence globale de commande (décision du 05/12/2026) : `SF-AAMMJJ-ÉTAB-NNN`, par exemple SF-261205-MK-031.
 *
 * Posée par la base à la création de la commande (`orders.reference_globale`, déclencheur `trg_orders_reference_globale`) ;
 * ce module ne sert qu'à la reconnaître et la décomposer (recherche de la console), et à la recalculer dans les tests.
 * Date en UTC (Conakry est à l'heure UTC), code d'établissement de 2 à 4 caractères, numéro court du jour sur 3 chiffres
 * (davantage au-delà de 999). Distincte de l'ancienne référence `orders.reference` (SF-4KVB9), qui ne change pas.
 */

export const FORME_REFERENCE_GLOBALE = /^SF-(\d{2})(\d{2})(\d{2})-([A-Z0-9]{2,4})-(\d{3,})$/;
export const FORME_CODE_ETABLISSEMENT = /^[A-Z0-9]{2,4}$/;

export function formaterReferenceGlobale(creeLe: Date, codeEtablissement: string, numeroCourt: number): string {
  if (Number.isNaN(creeLe.getTime())) throw new Error("Date de commande invalide.");
  if (!FORME_CODE_ETABLISSEMENT.test(codeEtablissement)) throw new Error("Code d'établissement invalide.");
  if (!Number.isInteger(numeroCourt) || numeroCourt < 1) throw new Error("Numéro court invalide.");
  const aa = String(creeLe.getUTCFullYear() % 100).padStart(2, "0");
  const mm = String(creeLe.getUTCMonth() + 1).padStart(2, "0");
  const jj = String(creeLe.getUTCDate()).padStart(2, "0");
  return `SF-${aa}${mm}${jj}-${codeEtablissement}-${String(numeroCourt).padStart(3, "0")}`;
}

export interface ReferenceGlobaleLue {
  /** Jour de la commande, `AAAA-MM-JJ` (UTC, siècle 2000). */
  jour: string;
  codeEtablissement: string;
  numeroCourt: number;
}

/** Décompose une saisie (« sf-261205-mk-031 », espaces tolérés) ; `null` si ce n'est pas une référence globale. */
export function lireReferenceGlobale(saisie: string): ReferenceGlobaleLue | null {
  const m = FORME_REFERENCE_GLOBALE.exec(saisie.trim().toUpperCase().replace(/\s+/g, ""));
  if (!m) return null;
  const [, aa, mm, jj, code, numero] = m;
  const jour = `20${aa}-${mm}-${jj}`;
  const date = new Date(`${jour}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== jour) return null;
  return { jour, codeEtablissement: code, numeroCourt: Number.parseInt(numero, 10) };
}
