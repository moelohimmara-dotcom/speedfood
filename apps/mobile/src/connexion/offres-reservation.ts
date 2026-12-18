// Offres sur créneau à la réservation d'une table (concept The Fork, côté application). Logique PURE et contrôles : l'écran ne fait qu'afficher. Le serveur reste seul juge : il vérifie que
// l'offre est valable pour ce créneau, ce groupe et ce nombre de places, et la refuse si l'équipe a coupé les offres (réglage `offres_creneau`). Ici, une offre manquante ne casse jamais l'écran :
// toute panne ou toute offre coupée donne une liste vide, sans message ni verrou.
import { creneauxDuJour } from '../domaine/creneaux-reservation.ts';
import { heureOffre, type OffreDeReservation, type OffreDuJour } from '../../../../packages/shared/src/contracts/offres-creneau.ts';

/** Ce que les offres demandent de la session (la vraie `GestionSession`, ou une doublure) : facultatif, une session sans offres rend simplement des listes vides. */
export interface SessionOffresReservation {
  offresDuJour?(restaurantId: string, jour: string): Promise<OffreDuJour[]>;
  offresDeReservations?(ids: string[]): Promise<OffreDeReservation[]>;
}

/** Une offre se choisit si le groupe l'atteint (minimum de personnes) ET s'il reste assez de places pour tout le groupe. */
export function offreUtilisable(o: Pick<OffreDuJour, 'personnesMin' | 'placesRestantes'>, nbPersonnes: number): boolean {
  return nbPersonnes >= o.personnesMin && o.placesRestantes >= nbPersonnes;
}

/** Les créneaux (ISO, heure de Conakry = UTC) qui tombent dans la plage de l'offre : début inclus, fin exclue, comme la base. */
export function creneauxDansOffre(creneaux: readonly string[], o: Pick<OffreDuJour, 'heureDebutMin' | 'heureFinMin'>): string[] {
  return creneaux.filter(c => { const d = new Date(c); const m = d.getUTCHours() * 60 + d.getUTCMinutes(); return m >= o.heureDebutMin && m < o.heureFinMin; });
}

function creneauxProposes(jour: string, maintenantMs: number, offre: Pick<OffreDuJour, 'heureDebutMin' | 'heureFinMin'> | null): string[] {
  const tous = creneauxDuJour(jour, maintenantMs);
  return offre === null ? tous : creneauxDansOffre(tous, offre);
}

/** Les heures (0 à 23) proposées ce jour-là : toutes, ou seulement celles de l'offre choisie. */
export function heuresProposees(jour: string, maintenantMs: number, offre: Pick<OffreDuJour, 'heureDebutMin' | 'heureFinMin'> | null): number[] {
  return [...new Set(creneauxProposes(jour, maintenantMs, offre).map(c => new Date(c).getUTCHours()))];
}

/** Les quarts d'heure proposés pour une heure donnée : tous, ou seulement ceux de l'offre choisie. */
export function quartsProposes(jour: string, heure: number, maintenantMs: number, offre: Pick<OffreDuJour, 'heureDebutMin' | 'heureFinMin'> | null): string[] {
  if (!Number.isInteger(heure) || heure < 0 || heure > 23) return [];
  return creneauxProposes(jour, maintenantMs, offre).filter(c => new Date(c).getUTCHours() === heure);
}

/** Pour le client : « de 15:00 à 17:00 · 4 places restantes ». */
export function resumeOffreDuJour(o: Pick<OffreDuJour, 'heureDebutMin' | 'heureFinMin' | 'placesRestantes'>): string {
  const places = o.placesRestantes === 0 ? 'complète' : o.placesRestantes + ' ' + (o.placesRestantes === 1 ? 'place restante' : 'places restantes');
  return 'de ' + heureOffre(o.heureDebutMin) + ' à ' + heureOffre(o.heureFinMin) + ' · ' + places;
}

/** Offres d'aujourd'hui à mettre en avant dans le bloc de réservation : celles qui ont encore de la place, deux au plus, dans l'ordre reçu. */
export function offresAMontrer(offres: readonly OffreDuJour[], max = 2): OffreDuJour[] {
  return offres.filter(o => o.placesRestantes > 0).slice(0, max);
}

/** Accroche : le libellé composé par le serveur, la plage et les places restantes (rien d'inventé). */
export function libelleOffreAccroche(o: Pick<OffreDuJour, 'libelle' | 'heureDebutMin' | 'heureFinMin' | 'placesRestantes'>): string {
  return o.libelle + ' · ' + resumeOffreDuJour(o);
}

export interface EtatOffresDuJour { jour: string; offres: OffreDuJour[] }

/**
 * Lecture des offres du jour choisi. Une lecture plus récente remplace celle en cours : la réponse tardive d'un autre jour est ignorée. Toute panne (réseau, réponse illisible, offres coupées
 * côté serveur) rend une liste vide : le formulaire de réservation reste utilisable sans offre.
 */
export function creerControleOffresDuJour(session: SessionOffresReservation, publier: (etat: EtatOffresDuJour) => void) {
  let revision = 0;
  let ferme = false;
  async function lire(restaurantId: string, jour: string): Promise<void> {
    if (ferme) return;
    const n = ++revision;
    let offres: OffreDuJour[] = [];
    try { if (session.offresDuJour) offres = await session.offresDuJour(restaurantId, jour); } catch { offres = []; }
    if (ferme || n !== revision) return;
    publier({ jour, offres });
  }
  return { lire, fermer() { ferme = true; revision++; } };
}

/** Libellé de l'offre de chaque réservation qui en a une (identifiant → libellé). Vide sans réservation (aucun appel), sans offres ouvertes ou en cas de panne. */
export async function lireLibellesOffres(session: SessionOffresReservation, ids: string[]): Promise<Record<string, string>> {
  if (ids.length === 0 || !session.offresDeReservations) return {};
  try {
    const lues = await session.offresDeReservations(ids);
    return Object.fromEntries(lues.map(o => [o.reservationId, o.offre]));
  } catch { return {}; }
}
