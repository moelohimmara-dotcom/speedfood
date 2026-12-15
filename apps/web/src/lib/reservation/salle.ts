import type { EntreeCarnet } from "../contracts/carnet";
import type { AffectationJour, TableSalle } from "../contracts/salle";

/** Aides d'affichage du plan de salle (SF-PIVOT-003, lot 4). Aucune règle de chevauchement ici : c'est la base qui la tient. */

const collateur = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });
const ATTENDUES = new Set(["demandee", "confirmee"]);
const parHeure = (a: { creneau: string }, b: { creneau: string }) => Date.parse(a.creneau) - Date.parse(b.creneau);

export function grouperParZone(tables: readonly TableSalle[]): { zone: string; tables: TableSalle[] }[] {
  const zones = new Map<string, TableSalle[]>();
  for (const t of tables) zones.set(t.zone, [...(zones.get(t.zone) ?? []), t]);
  return [...zones]
    .sort(([a], [b]) => collateur.compare(a, b))
    .map(([zone, liste]) => ({ zone, tables: [...liste].sort((a, b) => collateur.compare(a.numero, b.numero)) }));
}

export function occupationParTable(affectations: readonly AffectationJour[], entrees: readonly EntreeCarnet[]): Map<string, EntreeCarnet[]> {
  const parId = new Map(entrees.map((e) => [e.id, e]));
  const resultat = new Map<string, EntreeCarnet[]>();
  for (const a of affectations) {
    const e = parId.get(a.reservationId);
    if (!e) continue;
    for (const tableId of a.tableIds) resultat.set(tableId, [...(resultat.get(tableId) ?? []), e].sort(parHeure));
  }
  return resultat;
}

export function aPlacer(entrees: readonly EntreeCarnet[], affectations: readonly AffectationJour[]): EntreeCarnet[] {
  const placees = new Set(affectations.filter((a) => a.tableIds.length > 0).map((a) => a.reservationId));
  return entrees.filter((e) => ATTENDUES.has(e.statut) && !placees.has(e.id)).sort(parHeure);
}

/** Places qui manquent pour ces personnes (0 si c'est assez). Indicatif : le restaurant peut serrer une table. */
export function placesManquantes(tables: readonly TableSalle[], tableIds: readonly string[], nbPersonnes: number): number {
  const choisies = new Set(tableIds);
  const total = tables.filter((t) => t.active && choisies.has(t.id)).reduce((somme, t) => somme + t.places, 0);
  return Math.max(0, nbPersonnes - total);
}
