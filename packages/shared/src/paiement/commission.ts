/**
 * Commission Speedfood (décision du 05/12/2026) : 10 % du sous-total, c'est-à-dire du montant du repas hors livraison.
 *
 * La valeur qui fait foi est en base : `parametres_paiement.commission_speedfood_permille` (100 pour mille, réglable dans
 * la console sans déploiement). Cette constante n'est que le repli quand la ligne est illisible, pour que le code et la
 * base ne donnent jamais deux taux différents.
 */
export const COMMISSION_SPEEDFOOD_PERMILLE_DEFAUT = 100;

/** Frais fixe Speedfood par commande : retiré le 05/12/2026 (la commission est seulement les 10 %). Repli seulement. */
export const FRAIS_SPEEDFOOD_COMMANDE_GNF_DEFAUT = 0;

/** Taux de commission (0,10) à partir d'une valeur en pour-mille ; une valeur absente ou hors bornes donne le repli. */
export function tauxCommissionDepuisPermille(permille: unknown): number {
  const n = Number(permille);
  const valeur = permille === null || permille === undefined || !Number.isInteger(n) || n < 0 || n > 1000 ? COMMISSION_SPEEDFOOD_PERMILLE_DEFAUT : n;
  return valeur / 1000;
}
