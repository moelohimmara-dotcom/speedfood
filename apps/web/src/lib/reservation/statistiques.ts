import type { PeriodeStatistiques, StatistiquesReservations } from "../contracts/statistiques";

/** Aides d'affichage des statistiques (SF-PIVOT-003, lot 6). Aucun calcul de taux ici : la base les calcule, ou renvoie « pas de donnée ». */

export function libelleTaux(taux: number | null): string {
  return taux === null ? "Pas assez de données" : `${taux} %`;
}

export function libellePeriode(jours: PeriodeStatistiques): string {
  return `${jours} derniers jours`;
}

export function maximumSerie(serie: StatistiquesReservations["serie"]): number {
  return Math.max(1, ...serie.map((j) => j.reservations));
}

/** Rien à montrer : aucune réservation sur la période, ou restaurant de démonstration (exclu des statistiques). */
export function sansDonnees(s: StatistiquesReservations): boolean {
  return s.demonstration || s.reservations.total === 0;
}

export function jourCourt(jour: string): string {
  return `${jour.slice(8, 10)}/${jour.slice(5, 7)}`;
}
