/**
 * Lot 3 de la recherche (01/12/2026) : apprendre de ce que les clients font vraiment, sans rien savoir d'eux. Fonctions pures.
 *
 * 1. EXPLORATION (bandit manchot, échantillonnage de Thompson) : chaque « bras » (une famille de plats, une base comme le foutou) a un taux de
 *    toucher inconnu. On le modélise par une loi Bêta(touchés + 1, affichés − touchés + 1) et on tire une valeur au hasard pour chaque bras :
 *    un bras qui marche sort souvent en tête, un bras peu montré garde une chance d'être essayé (c'est l'exploration).
 *    Tant qu'il y a trop peu d'affichages au total (SEUIL_ACTIVATION), l'ordre d'origine est gardé tel quel : rien ne bouge sans données.
 * 2. SOUVENT COMMANDÉS ENSEMBLE : paires de plats d'une même commande réelle, comptées chaque nuit par la base. Une paire n'est montrée
 *    qu'à partir de SEUIL_PAIRE commandes communes : en dessous, c'est du hasard, pas une habitude.
 */

export interface StatBras {
  affiches: number;
  touches: number;
}

/** Affichages totaux (tous bras d'une rubrique, 30 derniers jours) en dessous desquels l'ordre d'origine est gardé. */
export const SEUIL_ACTIVATION = 300;
/** Commandes communes minimales pour montrer « souvent commandés ensemble ». */
export const SEUIL_PAIRE = 5;

/** Générateur pseudo-aléatoire déterministe (mulberry32) : mêmes graines, mêmes tirages (tests, et un même ordre pour une même visite). */
export function hasard(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normale(alea: () => number): number {
  // Box-Muller.
  const u = Math.max(alea(), 1e-12);
  const v = alea();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Tirage d'une loi Gamma(forme, 1) par la méthode de Marsaglia et Tsang (forme ≥ 1 ; sinon astuce de la puissance). */
export function tirageGamma(forme: number, alea: () => number): number {
  if (forme < 1) return tirageGamma(forme + 1, alea) * Math.pow(Math.max(alea(), 1e-12), 1 / forme);
  const d = forme - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number;
    let v: number;
    do {
      x = normale(alea);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = alea();
    if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

/** Tirage d'une loi Bêta(a, b) = X / (X + Y), X ~ Gamma(a), Y ~ Gamma(b). */
export function tirageBeta(a: number, b: number, alea: () => number): number {
  const x = tirageGamma(a, alea);
  const y = tirageGamma(b, alea);
  return x / (x + y);
}

/** Taux de toucher tiré pour un bras (Thompson). Les valeurs aberrantes (touchés > affichés) sont bornées. */
export function tirageBras(s: StatBras | undefined, alea: () => number): number {
  const affiches = Math.max(0, Math.floor(s?.affiches ?? 0));
  const touches = Math.min(affiches, Math.max(0, Math.floor(s?.touches ?? 0)));
  return tirageBeta(touches + 1, affiches - touches + 1, alea);
}

/** Vrai quand la rubrique a assez de données pour que l'exploration modifie l'ordre. */
export function banditActif(stats: ReadonlyMap<string, StatBras>): boolean {
  let total = 0;
  for (const s of stats.values()) total += Math.max(0, s.affiches);
  return total >= SEUIL_ACTIVATION;
}

/**
 * Ordonne des éléments par échantillonnage de Thompson sur leur bras, À L'INTÉRIEUR de groupes qui restent dans l'ordre (par exemple les
 * familles du moment d'abord). Sans données suffisantes, l'ordre d'origine est rendu tel quel.
 */
export function ordonnerParBandit<T>(elements: readonly T[], bras: (e: T) => string, stats: ReadonlyMap<string, StatBras>, alea: () => number, groupe: (e: T) => number = () => 0): T[] {
  if (!banditActif(stats)) return [...elements];
  const tirages = new Map<T, number>();
  for (const e of elements) tirages.set(e, tirageBras(stats.get(bras(e)), alea));
  return elements
    .map((e, i) => ({ e, i }))
    .sort((x, y) => groupe(x.e) - groupe(y.e) || tirages.get(y.e)! - tirages.get(x.e)! || x.i - y.i)
    .map((x) => x.e);
}

/** Coefficient (0,8 à 1,2) qui ajuste la pertinence d'une découverte selon le bras ; 1 sans données suffisantes. */
export function coefficientBandit(bras: string, stats: ReadonlyMap<string, StatBras>, alea: () => number): number {
  if (!banditActif(stats)) return 1;
  return 0.8 + 0.4 * tirageBras(stats.get(bras), alea);
}

export interface Paire {
  articleA: string;
  articleB: string;
  nombre: number;
}

/** Plats souvent commandés avec `articleId` (au moins SEUIL_PAIRE commandes communes), du plus fréquent au moins fréquent. */
export function souventEnsemble(articleId: string, paires: readonly Paire[], max = 3, seuil = SEUIL_PAIRE): { articleId: string; nombre: number }[] {
  return paires
    .filter((p) => p.nombre >= seuil && (p.articleA === articleId || p.articleB === articleId))
    .map((p) => ({ articleId: p.articleA === articleId ? p.articleB : p.articleA, nombre: p.nombre }))
    .sort((a, b) => b.nombre - a.nombre || a.articleId.localeCompare(b.articleId))
    .slice(0, max);
}

/** Les paires les plus fréquentes d'un restaurant (au-dessus du seuil), pour « Souvent commandés ensemble » sur sa page. */
export function pairesDuRestaurant(paires: readonly Paire[], max = 4, seuil = SEUIL_PAIRE): Paire[] {
  return paires.filter((p) => p.nombre >= seuil).sort((a, b) => b.nombre - a.nombre).slice(0, max);
}

/** Taux de toucher observé (pour le tableau de bord), ou `null` sans affichage. */
export function tauxToucher(s: StatBras): number | null {
  return s.affiches > 0 ? Math.min(1, s.touches / s.affiches) : null;
}
