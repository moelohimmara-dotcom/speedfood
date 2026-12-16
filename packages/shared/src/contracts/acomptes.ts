/**
 * Acomptes de réservation (SF-PIVOT-003, lot 7), vue du restaurateur. Le restaurant et l'opérateur ne figurent jamais dans une demande : le serveur les tire du jeton.
 * La liste ne porte aucune coordonnée de client : la référence de la réservation suffit à la retrouver dans le carnet.
 */

export const ETATS_ACOMPTE = ["non_requis", "attendu", "paye", "a_rembourser", "rembourse", "conserve"] as const;
export type EtatAcompte = (typeof ETATS_ACOMPTE)[number];

export interface AcompteRestaurant {
  reference: string;
  creneau: string;
  nbPersonnes: number;
  statut: string;
  etat: EtatAcompte;
  montantGnf: number;
  echeanceLe: string | null;
  payeLe: string | null;
}

export interface AcomptesRestaurant {
  /** Interrupteur `acompte_reservation` : faux = aucun acompte n'est demandé aux clients. */
  actif: boolean;
  acomptes: AcompteRestaurant[];
}

const objet = (v: unknown) => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const illisible = (): never => {
  throw new Error("ACOMPTES_ILLISIBLES");
};
const entier = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : illisible());
const texte = (v: unknown): string => (typeof v === "string" && v.length > 0 ? v : illisible());
const dateOuNull = (v: unknown): string | null => (v === null ? null : texte(v));

/** Lecture STRICTE de la réponse de l'API (avec le « ok ») : une forme douteuse est une panne. */
export function lireReponseAcomptes(v: unknown): AcomptesRestaurant {
  const o = objet(v);
  if (!o || o.ok !== true || Object.keys(o).length !== 3 || typeof o.actif !== "boolean" || !Array.isArray(o.acomptes)) return illisible();
  const cles = ["reference", "creneau", "nbPersonnes", "statut", "etat", "montantGnf", "echeanceLe", "payeLe"];
  return {
    actif: o.actif,
    acomptes: o.acomptes.map((x) => {
      const a = objet(x);
      if (!a || Object.keys(a).length !== cles.length || cles.some((c) => !Object.hasOwn(a, c))) return illisible();
      if (!ETATS_ACOMPTE.includes(a.etat as EtatAcompte)) return illisible();
      return {
        reference: texte(a.reference),
        creneau: texte(a.creneau),
        nbPersonnes: entier(a.nbPersonnes),
        statut: texte(a.statut),
        etat: a.etat as EtatAcompte,
        montantGnf: entier(a.montantGnf),
        echeanceLe: dateOuNull(a.echeanceLe),
        payeLe: dateOuNull(a.payeLe),
      };
    }),
  };
}

/**
 * Acompte vu par le CLIENT (lot 7b). Aucune référence de paiement, aucun identifiant interne : seulement l'état, le montant et les dates.
 * `acompte` est null quand aucun acompte n'est demandé. `simulation` : le paiement de démonstration est possible (restaurant de démonstration seulement).
 */
export interface AcompteClient {
  etat: EtatAcompte;
  montantGnf: number;
  echeanceLe: string | null;
  payeLe: string | null;
  rembourseLe: string | null;
}

export interface VueAcompteClient {
  simulation: boolean;
  acompte: AcompteClient | null;
}

/** Lecture STRICTE de la réponse de l'API au client (avec le « ok ») : une forme douteuse est une panne. */
export function lireReponseAcompteClient(v: unknown): VueAcompteClient {
  const o = objet(v);
  if (!o || o.ok !== true || Object.keys(o).length !== 3 || typeof o.simulation !== "boolean" || !Object.hasOwn(o, "acompte")) return illisible();
  if (o.acompte === null) return { simulation: o.simulation, acompte: null };
  const a = objet(o.acompte);
  const cles = ["etat", "montantGnf", "echeanceLe", "payeLe", "rembourseLe"];
  if (!a || Object.keys(a).length !== cles.length || cles.some((c) => !Object.hasOwn(a, c))) return illisible();
  if (!ETATS_ACOMPTE.includes(a.etat as EtatAcompte)) return illisible();
  return {
    simulation: o.simulation,
    acompte: { etat: a.etat as EtatAcompte, montantGnf: entier(a.montantGnf), echeanceLe: dateOuNull(a.echeanceLe), payeLe: dateOuNull(a.payeLe), rembourseLe: dateOuNull(a.rembourseLe) },
  };
}

/** Réponse au paiement simulé : seulement « ok ». */
export function lireReponsePaiementAcompte(v: unknown): true {
  const o = objet(v);
  return o && o.ok === true && Object.keys(o).length === 1 ? true : illisible();
}
