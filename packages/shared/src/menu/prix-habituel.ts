import { cleFormat, libelleFormat } from "./formats-plats";

/**
 * Prix habituel et signaux de prix (lot C4b, maquette D écrans 1 à 4). Règles :
 *  - on ne compare que le MÊME plat (offres exactes de la recherche, ni voisins ni suggestions larges) au MÊME format déclaré ;
 *  - le prix habituel est la médiane du quartier, publiée seulement avec au moins `minPrix` prix venant de `minAdresses` établissements ;
 *    sinon celle de la commune, avec les mêmes seuils ; sinon aucune (on montre les prix connus, sans jugement) ;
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
  article: { id: string; prixGnf: number; format?: string | null; formatQuantite?: number | null };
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

export interface PrixHabituel {
  cle: string;
  /** « demi », « 500 g »… */
  libelleFormat: string;
  /** Médiane en GNF (entier), ou `null` si les seuils ne sont pas atteints. */
  medianeGnf: number | null;
  portee: PorteePrix | null;
  /** Ce que l'on sait dans le quartier (ou la commune sans quartier), pour dire pourquoi il n'y a pas de médiane. */
  nbPrix: number;
  nbAdresses: number;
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

/** Prix habituel par format, pour la zone. Sans zone connue : aucun prix habituel (on ne compare jamais tout le pays). */
export function prixHabituels(offres: readonly OffrePourPrixHabituel[], zone: ZoneComparaison | null, reglages: ReglagesComparateur): Map<string, PrixHabituel> {
  const resultat = new Map<string, PrixHabituel>();
  if (!zone || (!zone.quartierId && !zone.communeId)) return resultat;
  const parCle = new Map<string, OffrePourPrixHabituel[]>();
  for (const o of offres) {
    if (!retenue(o)) continue;
    const cle = cleFormat(o.article.format, o.article.formatQuantite);
    if (!cle) continue;
    const liste = parCle.get(cle) ?? [];
    liste.push(o);
    parCle.set(cle, liste);
  }
  const mesure = (liste: OffrePourPrixHabituel[]) => ({ prix: liste.map((o) => o.article.prixGnf), adresses: new Set(liste.map((o) => o.restaurant.id)).size });
  const suffisant = (m: { prix: number[]; adresses: number }) => m.prix.length >= reglages.minPrix && m.adresses >= reglages.minAdresses;
  for (const [cle, liste] of parCle) {
    const premier = liste[0].article;
    const libelle = libelleFormat(premier.format, premier.formatQuantite) ?? cle;
    const duQuartier = zone.quartierId ? mesure(liste.filter((o) => o.restaurant.quartierId === zone.quartierId)) : null;
    const deLaCommune = zone.communeId ? mesure(liste.filter((o) => o.restaurant.communeId === zone.communeId)) : null;
    const base = duQuartier ?? deLaCommune!;
    if (duQuartier && suffisant(duQuartier)) {
      resultat.set(cle, { cle, libelleFormat: libelle, medianeGnf: mediane(duQuartier.prix), portee: "quartier", nbPrix: duQuartier.prix.length, nbAdresses: duQuartier.adresses });
    } else if (deLaCommune && suffisant(deLaCommune)) {
      resultat.set(cle, { cle, libelleFormat: libelle, medianeGnf: mediane(deLaCommune.prix), portee: "commune", nbPrix: deLaCommune.prix.length, nbAdresses: deLaCommune.adresses });
    } else {
      resultat.set(cle, { cle, libelleFormat: libelle, medianeGnf: null, portee: null, nbPrix: base.prix.length, nbAdresses: base.adresses });
    }
  }
  return resultat;
}

/** Signal d'une offre face au prix habituel de son format ; `null` sans format ou sans prix habituel publié. */
export function signalPrix(o: OffrePourPrixHabituel, habituels: Map<string, PrixHabituel>, reglages: ReglagesComparateur): SignalPrix | null {
  if (!retenue(o)) return null;
  const cle = cleFormat(o.article.format, o.article.formatQuantite);
  const h = cle ? habituels.get(cle) : undefined;
  if (!h || h.medianeGnf === null) return null;
  const seuil = Math.round((h.medianeGnf * reglages.ecartPermille) / 1000);
  const ecart = o.article.prixGnf - h.medianeGnf;
  if (seuil > 0 && ecart <= -seuil) return { type: "bon_prix", ecartGnf: -ecart };
  if (seuil > 0 && ecart >= seuil) return { type: "plus_cher", ecartGnf: ecart };
  return { type: "habituel" };
}

/** Format le plus représenté parmi les offres (pour la ligne de résumé) ; `null` si aucune offre n'a de format. */
export function formatPrincipal(habituels: Map<string, PrixHabituel>): PrixHabituel | null {
  let meilleur: PrixHabituel | null = null;
  for (const h of habituels.values()) {
    if (!meilleur || (h.medianeGnf !== null) > (meilleur.medianeGnf !== null) || ((h.medianeGnf !== null) === (meilleur.medianeGnf !== null) && h.nbPrix > meilleur.nbPrix)) meilleur = h;
  }
  return meilleur;
}
