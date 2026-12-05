import { cleFormat, libelleFormat, nomDeComparaison } from "./formats-plats";

/**
 * Prix habituel et signaux de prix (lot C4b, maquette D écrans 1 à 4). Règles :
 *  - on ne compare que le MÊME plat : offres exactes de la recherche (ni voisins, ni orthographe proche, ni suggestions larges),
 *    même nom de comparaison (« Poulet braisé » ≠ « Sandwich au poulet ») et MÊME format déclaré ;
 *  - le prix habituel est la médiane du quartier, publiée seulement avec au moins `minPrix` prix venant de `minAdresses` établissements ;
 *    sinon celle de la commune, avec les mêmes seuils ; sinon aucune (on montre les prix connus, sans jugement) ;
 *  - la médiane porte sur le prix normal (une promotion passagère ne fait pas baisser le prix habituel) ; un même prix déclaré deux fois
 *    par un établissement ne compte qu'une fois ;
 *  - « Bon prix » à partir de `ecartPermille` sous la médiane, « Plus cher » à partir d'autant au-dessus, « Prix habituel » entre les deux.
 * Les seuils sont des réglages en base (parametres_application), jamais figés ici. Fonctions pures.
 */

export interface ReglagesComparateur {
  minPrix: number;
  minAdresses: number;
  ecartPermille: number;
}

export interface OffrePourPrixHabituel {
  niveau: "exact" | "proche" | "similaire";
  voisin?: boolean;
  /** `prixGnf` : prix payé (promotion comprise) ; `prixNormalGnf` : prix hors promotion, s'il diffère. */
  article: { id: string; nom: string; prixGnf: number; prixNormalGnf?: number | null; format?: string | null; formatQuantite?: number | null };
  restaurant: { id: string; quartierId?: string | null; communeId?: string | null };
}

export interface ZoneComparaison {
  quartierId: string | null;
  communeId: string | null;
  /** Noms affichés (« Kipé », « Ratoma »). */
  quartierNom?: string;
  communeNom?: string;
}

export type PorteePrix = "quartier" | "commune";

export interface Mesure {
  nbPrix: number;
  nbAdresses: number;
}

export interface PrixHabituel {
  /** Nom de comparaison et format : « poulet braise|demi ». */
  cle: string;
  /** Nom tel qu'un établissement l'écrit (le plus fréquent), pour l'affichage. */
  nomPlat: string;
  /** « demi », « 500 g »… */
  libelleFormat: string;
  /** Médiane en GNF (entier), ou `null` si les seuils ne sont pas atteints. */
  medianeGnf: number | null;
  portee: PorteePrix | null;
  /** Ce sur quoi porte la médiane publiée ; sans médiane, ce que l'on sait dans le quartier (ou la commune sans quartier). */
  nbPrix: number;
  nbAdresses: number;
  /** Sans médiane et avec un quartier : ce que l'on sait dans la commune, pour dire aussi pourquoi elle n'a pas suffi. */
  commune?: Mesure;
}

export type SignalPrix = { type: "bon_prix"; ecartGnf: number } | { type: "habituel" } | { type: "plus_cher"; ecartGnf: number };

/** Médiane entière (moyenne arrondie des deux valeurs du milieu pour un nombre pair). */
export function mediane(valeurs: readonly number[]): number | null {
  if (valeurs.length === 0) return null;
  const v = [...valeurs].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 === 1 ? v[m] : Math.round((v[m - 1] + v[m]) / 2);
}

function retenue(o: OffrePourPrixHabituel): boolean {
  return o.niveau === "exact" && !o.voisin && Number.isSafeInteger(o.article.prixGnf) && o.article.prixGnf > 0;
}

function prixNormal(o: OffrePourPrixHabituel): number {
  const n = o.article.prixNormalGnf;
  return typeof n === "number" && Number.isSafeInteger(n) && n > 0 ? n : o.article.prixGnf;
}

/** Clé de comparaison d'une offre ; `null` hors comparaison (pas de format, nom vide, offre non retenue). */
export function cleComparaison(o: OffrePourPrixHabituel): string | null {
  if (!retenue(o)) return null;
  const format = cleFormat(o.article.format, o.article.formatQuantite);
  const nom = nomDeComparaison(o.article.nom);
  return format && nom ? `${nom}|${format}` : null;
}

function nomLePlusFrequent(liste: readonly OffrePourPrixHabituel[]): string {
  const compte = new Map<string, number>();
  for (const o of liste) compte.set(o.article.nom.trim(), (compte.get(o.article.nom.trim()) ?? 0) + 1);
  return [...compte.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"))[0][0];
}

/** Prix habituel par plat et format, pour la zone. Sans zone connue : aucun prix habituel (on ne compare jamais tout le pays). */
export function prixHabituels(offres: readonly OffrePourPrixHabituel[], zone: ZoneComparaison | null, reglages: ReglagesComparateur): Map<string, PrixHabituel> {
  const resultat = new Map<string, PrixHabituel>();
  if (!zone || (!zone.quartierId && !zone.communeId)) return resultat;
  const parCle = new Map<string, OffrePourPrixHabituel[]>();
  for (const o of offres) {
    const cle = cleComparaison(o);
    if (!cle) continue;
    const liste = parCle.get(cle) ?? [];
    liste.push(o);
    parCle.set(cle, liste);
  }
  const mesure = (liste: OffrePourPrixHabituel[]) => {
    // Un même prix déclaré deux fois par un établissement (plat en double) ne compte qu'une fois.
    const uniques = new Map<string, number>();
    for (const o of liste) uniques.set(`${o.restaurant.id}|${prixNormal(o)}`, prixNormal(o));
    return { prix: [...uniques.values()], adresses: new Set(liste.map((o) => o.restaurant.id)).size };
  };
  const suffisant = (m: { prix: number[]; adresses: number }) => m.prix.length >= reglages.minPrix && m.adresses >= reglages.minAdresses;
  for (const [cle, liste] of parCle) {
    const premier = liste[0].article;
    const base = { cle, nomPlat: nomLePlusFrequent(liste), libelleFormat: libelleFormat(premier.format, premier.formatQuantite) ?? cle };
    const duQuartier = zone.quartierId ? mesure(liste.filter((o) => o.restaurant.quartierId === zone.quartierId)) : null;
    const deLaCommune = zone.communeId ? mesure(liste.filter((o) => o.restaurant.communeId === zone.communeId)) : null;
    // Aucun prix ni dans le quartier ni dans la commune : rien à dire de ce plat ici (ni résumé, ni signal).
    if ((duQuartier?.prix.length ?? 0) === 0 && (deLaCommune?.prix.length ?? 0) === 0) continue;
    if (duQuartier && suffisant(duQuartier)) {
      resultat.set(cle, { ...base, medianeGnf: mediane(duQuartier.prix), portee: "quartier", nbPrix: duQuartier.prix.length, nbAdresses: duQuartier.adresses });
    } else if (deLaCommune && suffisant(deLaCommune)) {
      resultat.set(cle, { ...base, medianeGnf: mediane(deLaCommune.prix), portee: "commune", nbPrix: deLaCommune.prix.length, nbAdresses: deLaCommune.adresses });
    } else {
      const connu = (duQuartier ?? deLaCommune)!;
      resultat.set(cle, {
        ...base, medianeGnf: null, portee: null, nbPrix: connu.prix.length, nbAdresses: connu.adresses,
        ...(duQuartier && deLaCommune ? { commune: { nbPrix: deLaCommune.prix.length, nbAdresses: deLaCommune.adresses } } : {}),
      });
    }
  }
  return resultat;
}

/** Signal d'une offre face au prix habituel de SON plat et SON format ; `null` sans format ou sans prix habituel publié. */
export function signalPrix(o: OffrePourPrixHabituel, habituels: Map<string, PrixHabituel>, reglages: ReglagesComparateur): SignalPrix | null {
  const cle = cleComparaison(o);
  const h = cle ? habituels.get(cle) : undefined;
  if (!h || h.medianeGnf === null) return null;
  const seuil = Math.round((h.medianeGnf * reglages.ecartPermille) / 1000);
  const ecart = o.article.prixGnf - h.medianeGnf;
  if (seuil > 0 && ecart <= -seuil) return { type: "bon_prix", ecartGnf: -ecart };
  if (seuil > 0 && ecart >= seuil) return { type: "plus_cher", ecartGnf: ecart };
  return { type: "habituel" };
}

/**
 * Groupe résumé en tête des résultats : d'abord celui dont le nom est exactement la recherche, puis un groupe à médiane publiée,
 * puis le plus fourni. `null` si aucune offre n'a de format.
 */
export function formatPrincipal(habituels: Map<string, PrixHabituel>, requete = ""): PrixHabituel | null {
  const cible = nomDeComparaison(requete);
  const rang = (h: PrixHabituel): [number, number, number] => [h.cle.split("|")[0] === cible && cible ? 1 : 0, h.medianeGnf !== null ? 1 : 0, h.nbPrix];
  let meilleur: PrixHabituel | null = null;
  for (const h of habituels.values()) {
    if (!meilleur) { meilleur = h; continue; }
    const a = rang(h), b = rang(meilleur);
    if (a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] > b[2])))) meilleur = h;
  }
  return meilleur;
}
