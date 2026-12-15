/**
 * Statistiques des réservations (SF-PIVOT-003, lot 6). Le restaurant et l'opérateur ne figurent jamais dans une demande : le serveur les tire du jeton.
 * Les taux sont `null` quand il n'y a rien à comparer : on n'affiche jamais un taux inventé.
 */

export const PERIODES_STATISTIQUES = [7, 30, 90] as const;
export type PeriodeStatistiques = (typeof PERIODES_STATISTIQUES)[number];
export const PERIODE_STATISTIQUES_DEFAUT: PeriodeStatistiques = 30;

export interface StatistiquesReservations {
  demonstration: boolean;
  joursPeriode: PeriodeStatistiques;
  reservations: { total: number; enAttente: number; confirmees: number; refusees: number; annulees: number; honorees: number; nonHonorees: number };
  couverts: { reserves: number; honores: number; nonHonores: number };
  tauxConfirmation: number | null;
  tauxAbsence: number | null;
  plats: { portions: number; top: { nom: string; quantite: number }[] };
  origines: { enLigne: number; telephone: number; passage: number };
  serie: { jour: string; reservations: number; couverts: number }[];
}

/** « 7 », « 30 » ou « 90 » exactement ; absent = 30 ; tout le reste = null (refusé). */
export function lirePeriodeStatistiques(v: string | undefined): PeriodeStatistiques | null {
  if (v === undefined) return PERIODE_STATISTIQUES_DEFAUT;
  return v === "7" ? 7 : v === "30" ? 30 : v === "90" ? 90 : null;
}

const objet = (v: unknown) => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const entier = (v: unknown): number => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0) throw new Error("STATISTIQUES_ILLISIBLES");
  return v;
};
const pourcentage = (v: unknown): number | null => {
  if (v === null) return null;
  const n = entier(v);
  if (n > 100) throw new Error("STATISTIQUES_ILLISIBLES");
  return n;
};
function sousObjet(v: unknown, cles: string[]): Record<string, unknown> {
  const o = objet(v);
  if (!o || Object.keys(o).length !== cles.length || cles.some((c) => !Object.hasOwn(o, c))) throw new Error("STATISTIQUES_ILLISIBLES");
  return o;
}

/** Lecture STRICTE de la réponse de l'API (sans le « ok ») : une forme douteuse est une panne. */
export function lireReponseStatistiques(v: unknown): StatistiquesReservations {
  const o = objet(v);
  const cles = ["demonstration", "joursPeriode", "reservations", "couverts", "tauxConfirmation", "tauxAbsence", "plats", "origines", "serie"];
  if (!o || o.ok !== true || Object.keys(o).length !== cles.length + 1 || cles.some((c) => !Object.hasOwn(o, c))) throw new Error("STATISTIQUES_ILLISIBLES");
  if (typeof o.demonstration !== "boolean" || (o.joursPeriode !== 7 && o.joursPeriode !== 30 && o.joursPeriode !== 90)) throw new Error("STATISTIQUES_ILLISIBLES");
  const r = sousObjet(o.reservations, ["total", "enAttente", "confirmees", "refusees", "annulees", "honorees", "nonHonorees"]);
  const c = sousObjet(o.couverts, ["reserves", "honores", "nonHonores"]);
  const p = sousObjet(o.plats, ["portions", "top"]);
  const og = sousObjet(o.origines, ["enLigne", "telephone", "passage"]);
  if (!Array.isArray(p.top) || !Array.isArray(o.serie)) throw new Error("STATISTIQUES_ILLISIBLES");
  return {
    demonstration: o.demonstration,
    joursPeriode: o.joursPeriode,
    reservations: { total: entier(r.total), enAttente: entier(r.enAttente), confirmees: entier(r.confirmees), refusees: entier(r.refusees), annulees: entier(r.annulees), honorees: entier(r.honorees), nonHonorees: entier(r.nonHonorees) },
    couverts: { reserves: entier(c.reserves), honores: entier(c.honores), nonHonores: entier(c.nonHonores) },
    tauxConfirmation: pourcentage(o.tauxConfirmation),
    tauxAbsence: pourcentage(o.tauxAbsence),
    plats: {
      portions: entier(p.portions),
      top: p.top.map((t) => {
        const to = sousObjet(t, ["nom", "quantite"]);
        if (typeof to.nom !== "string") throw new Error("STATISTIQUES_ILLISIBLES");
        return { nom: to.nom, quantite: entier(to.quantite) };
      }),
    },
    origines: { enLigne: entier(og.enLigne), telephone: entier(og.telephone), passage: entier(og.passage) },
    serie: o.serie.map((j) => {
      const jo = sousObjet(j, ["jour", "reservations", "couverts"]);
      if (typeof jo.jour !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(jo.jour)) throw new Error("STATISTIQUES_ILLISIBLES");
      return { jour: jo.jour, reservations: entier(jo.reservations), couverts: entier(jo.couverts) };
    }),
  };
}
