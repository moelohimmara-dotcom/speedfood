/**
 * Règles et garde-fous de la commande, partagés par le site, l'API et l'appli (29/11/2026, demande de Malika).
 * Fonctions pures, sans réseau : le serveur reste juge (il les applique à l'envoi), les écrans les montrent avant.
 *
 *  - Budget plancher : aucun budget proposé sous 15 000 GNF (en dessous, pas de repas sérieux : on le dit et on propose le plus petit montant utile).
 *  - Livraison incluse sous 30 000 GNF : le total AVEC livraison doit tenir dans le budget ; sinon l'offre reste proposée « à retirer sur place ».
 *  - Minimum de commande par restaurant (réglage du restaurateur, 0 = aucun) : en dessous, l'envoi est refusé, avec le montant manquant.
 *  - Livraison (inspirée d'Uber Eats et Deliveroo) : livreurs Speedfood = distance seule (rayon) ; restaurant qui livre lui-même = ses zones déclarées
 *    (quartier ou commune) ; sans zone déclarée pendant le pilote = distance, affichée « Livraison à confirmer ».
 */

export const BUDGET_PLANCHER_GNF = 15_000;
export const SEUIL_LIVRAISON_INCLUSE_GNF = 30_000;
/** Plafond d'un minimum de commande saisi par un restaurateur (garde-fou de saisie). */
export const MINIMUM_COMMANDE_MAX_GNF = 2_000_000;
/** Montants proposés par « Dans mon budget » : jamais sous le plancher. */
export const BUDGETS_PROPOSES_GNF = [20_000, 30_000, 50_000, 75_000] as const;
/** Saisie de recherche : au-delà, la saisie est coupée (protection de la mémoire et du temps de calcul). */
export const RECHERCHE_LONGUEUR_MAX = 100;

const gnf = (n: number) => `${Math.round(n).toLocaleString("fr-FR")} GNF`;

export type VerdictBudget = { ok: true; livraisonIncluse: boolean } | { ok: false; message: string; minimumUtile: number };

/** Le budget est-il exploitable ? Sous le plancher : message et plus petit montant utile. */
export function verifierBudget(budgetGnf: number): VerdictBudget {
  if (!Number.isFinite(budgetGnf) || budgetGnf < BUDGET_PLANCHER_GNF) {
    return { ok: false, message: `Budget trop bas pour un repas : choisissez au moins ${gnf(BUDGET_PLANCHER_GNF)}.`, minimumUtile: BUDGET_PLANCHER_GNF };
  }
  return { ok: true, livraisonIncluse: budgetGnf <= SEUIL_LIVRAISON_INCLUSE_GNF };
}

export interface ZoneDeclaree { communeId: string | null; quartierId: string | null }

/**
 * Livraison autorisée vers ce quartier ? Seulement si le restaurant y livre (ligne de ce quartier, ou de sa commune entière).
 * Sans zone déclarée : non (retrait seulement). Sans quartier connu (position seule) : `null` = la règle de distance du serveur décide.
 */
export function livraisonVersZoneAutorisee(zones: readonly ZoneDeclaree[], destination: { quartierId: string | null; communeId: string | null }): boolean | null {
  if (!destination.quartierId && !destination.communeId) return null;
  if (zones.length === 0) return false;
  return zones.some((z) => (destination.quartierId !== null && z.quartierId === destination.quartierId) || (destination.communeId !== null && z.communeId === destination.communeId));
}

export const MESSAGE_ZONE_NON_DESSERVIE = (lieu: string | null) =>
  `Ce restaurant ne livre pas${lieu ? ` à ${lieu}` : " à cette adresse"}. Choisissez « À emporter », ou un autre restaurant qui livre chez vous.`;

/** Minimum de commande : `null` si atteint (ou aucun minimum), sinon le montant manquant. */
export function manqueMinimumCommande(sousTotalGnf: number, minimumGnf: number | null | undefined): number | null {
  const minimum = typeof minimumGnf === "number" && Number.isFinite(minimumGnf) && minimumGnf > 0 ? Math.floor(minimumGnf) : 0;
  if (minimum === 0 || sousTotalGnf >= minimum) return null;
  return minimum - sousTotalGnf;
}

export function messageMinimumCommande(minimumGnf: number, manqueGnf: number): string {
  return `Minimum de commande dans ce restaurant : ${gnf(minimumGnf)}. Ajoutez encore ${gnf(manqueGnf)}.`;
}

/** Valeur de minimum saisie par un restaurateur : entier entre 0 et le plafond, sinon `null` (refusée). */
export function minimumCommandeSaisiValide(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v.replace(/[\s  ]/g, "")) : v;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > MINIMUM_COMMANDE_MAX_GNF) return null;
  return n;
}

/** Saisie de recherche ramenée à une longueur sûre (sans couper au milieu d'un caractère composé). */
export function saisieRechercheSure(saisie: string): string {
  return Array.from(saisie).slice(0, RECHERCHE_LONGUEUR_MAX).join("");
}
