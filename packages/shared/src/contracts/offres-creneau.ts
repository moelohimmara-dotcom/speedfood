import { DERNIER_CRENEAU_MINUTES, PAS_CRENEAU_MINUTES, PREMIER_CRENEAU_MINUTES, lireJourReservation } from "./reservation.ts";

/**
 * Offres sur créneau (concept The Fork, lot 1b). Contrat ADDITIF : aucune réponse de réservation existante ne change (l'application installée lit ses réponses de façon stricte).
 * L'offre d'une réservation se lit par des routes à part, que seul l'appelant qui la demande appelle. La base prévoit quatre types ; le lot 1 n'ouvre que la remise en % et l'article offert, sur place.
 */

export const TYPES_OFFRE_LOT1 = ["remise_pourcentage", "article_offert"] as const;
export type TypeOffre = (typeof TYPES_OFFRE_LOT1)[number];
export const PORTEES_REMISE_LOT1 = ["toute_carte", "hors_boissons"] as const;
export type PorteeRemise = (typeof PORTEES_REMISE_LOT1)[number];

export const POURCENTAGE_PAS = 5;
export const ARTICLE_OFFERT_MIN = 2;
export const ARTICLE_OFFERT_MAX = 80;
export const COUVERTS_OFFRE_MIN = 1;
export const COUVERTS_OFFRE_MAX = 500;
export const PERSONNES_MIN_OFFRE_MAX = 12;
export const DUREE_OFFRE_MAX_JOURS = 90;
/** Une plage d'offre tient dans les créneaux de réservation : de 10:00 au dernier créneau (22:45) inclus. */
export const HEURE_DEBUT_OFFRE_MIN = PREMIER_CRENEAU_MINUTES;
export const HEURE_FIN_OFFRE_MAX = DERNIER_CRENEAU_MINUTES + PAS_CRENEAU_MINUTES;
/** Nombre d'identifiants de réservation demandés en une fois pour lire leurs offres. */
export const IDS_OFFRES_MAX = 200;

const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CARACTERES_DE_CONTROLE = /[\u0000-\u001f\u007f]/g;
const JOUR_MS = 24 * 3600 * 1000;

export interface ValeursOffre {
  type: TypeOffre;
  pourcentage: number | null;
  portee: PorteeRemise | null;
  articleOffert: string | null;
  /** Jours ISO, triés, sans doublon : 1 = lundi … 7 = dimanche. */
  jours: number[];
  heureDebutMin: number;
  heureFinMin: number;
  couvertsParJour: number;
  personnesMin: number;
  debutLe: string;
  finLe: string;
}

/** Une offre telle que le RESTAURATEUR la voit. */
export interface OffreRestaurant extends ValeursOffre {
  id: string;
  libelle: string;
  arretee: boolean;
}

/** Une offre valable un jour donné, telle que le CLIENT la voit (aucune donnée du restaurant au-delà). */
export interface OffreDuJour {
  id: string;
  type: TypeOffre;
  libelle: string;
  heureDebutMin: number;
  heureFinMin: number;
  personnesMin: number;
  placesRestantes: number;
}

export interface OffreDeReservation {
  reservationId: string;
  offre: string;
}

export type LectureCorps<T> = { ok: true; valeurs: T } | { ok: false; message: string };

function objetPlat(v: unknown): Record<string, unknown> | null {
  return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}
const entier = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);
const nettoyer = (brut: string) => brut.replace(CARACTERES_DE_CONTROLE, " ").replace(/\s+/g, " ").trim();
const ecartJours = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / JOUR_MS);

/** Heure lisible d'une minute du jour : 900 → « 15:00 ». */
export function heureOffre(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Texte montré au client, composé par le SERVEUR (jamais saisi tel quel) et figé avec l'offre. */
export function composerLibelleOffre(v: Pick<ValeursOffre, "type" | "pourcentage" | "portee" | "articleOffert" | "personnesMin">): string {
  const base = v.type === "remise_pourcentage" ? `-${v.pourcentage} % ${v.portee === "hors_boissons" ? "sur la carte, hors boissons" : "sur toute la carte"}` : `Offert : ${v.articleOffert}`;
  return v.personnesMin > 1 ? `${base} (dès ${v.personnesMin} personnes)` : base;
}

const CLES_OFFRE = ["type", "pourcentage", "portee", "articleOffert", "jours", "heureDebutMin", "heureFinMin", "couvertsParJour", "personnesMin", "debutLe", "finLe"];

/**
 * Corps de `POST /restaurant/offres`. Les bornes de la remise (10 à 50 % par défaut) sont réglées par l'équipe : la base les vérifie au moment de la création ; ici, seulement la forme
 * (5 à 90 %, par paliers de 5). Aucune clé « restaurant » : le restaurant est celui de l'appartenance du compte.
 */
export function lireCorpsCreationOffre(v: unknown): LectureCorps<ValeursOffre> {
  const refus = (message: string) => ({ ok: false as const, message });
  const o = objetPlat(v);
  if (!o) return refus("Offre invalide.");
  for (const cle of Object.keys(o)) if (!CLES_OFFRE.includes(cle)) return refus("Offre invalide.");
  const type = (TYPES_OFFRE_LOT1 as readonly unknown[]).includes(o.type) ? (o.type as TypeOffre) : null;
  if (type === null) return refus("Choisissez le type d'offre : une remise ou un article offert.");

  let pourcentage: number | null = null;
  let portee: PorteeRemise | null = null;
  let articleOffert: string | null = null;
  if (type === "remise_pourcentage") {
    if (!entier(o.pourcentage) || o.pourcentage < 5 || o.pourcentage > 90 || o.pourcentage % POURCENTAGE_PAS !== 0) return refus(`La remise se choisit par paliers de ${POURCENTAGE_PAS} %.`);
    if (!(PORTEES_REMISE_LOT1 as readonly unknown[]).includes(o.portee)) return refus("Indiquez si la remise porte sur toute la carte ou hors boissons.");
    if (o.articleOffert !== undefined && o.articleOffert !== null) return refus("Offre invalide.");
    pourcentage = o.pourcentage;
    portee = o.portee as PorteeRemise;
  } else {
    if ((o.pourcentage !== undefined && o.pourcentage !== null) || (o.portee !== undefined && o.portee !== null)) return refus("Offre invalide.");
    const article = typeof o.articleOffert === "string" ? nettoyer(o.articleOffert) : "";
    if (article.length < ARTICLE_OFFERT_MIN || article.length > ARTICLE_OFFERT_MAX) return refus(`Décrivez l'article offert en ${ARTICLE_OFFERT_MIN} à ${ARTICLE_OFFERT_MAX} caractères.`);
    articleOffert = article;
  }

  if (!Array.isArray(o.jours) || o.jours.length === 0 || !o.jours.every((j) => entier(j) && j >= 1 && j <= 7)) return refus("Choisissez au moins un jour de la semaine.");
  const jours = [...new Set(o.jours as number[])].sort((a, b) => a - b);

  const d = o.heureDebutMin;
  const f = o.heureFinMin;
  if (!entier(d) || !entier(f) || d % PAS_CRENEAU_MINUTES !== 0 || f % PAS_CRENEAU_MINUTES !== 0 || d < HEURE_DEBUT_OFFRE_MIN || f > HEURE_FIN_OFFRE_MAX || d >= f) {
    return refus(`Choisissez une plage horaire entre ${heureOffre(HEURE_DEBUT_OFFRE_MIN)} et ${heureOffre(HEURE_FIN_OFFRE_MAX)}, par quarts d'heure, l'heure de fin après l'heure de début.`);
  }
  if (!entier(o.couvertsParJour) || o.couvertsParJour < COUVERTS_OFFRE_MIN || o.couvertsParJour > COUVERTS_OFFRE_MAX) {
    return refus(`Le nombre de places par jour doit être compris entre ${COUVERTS_OFFRE_MIN} et ${COUVERTS_OFFRE_MAX}.`);
  }
  const personnesMin = o.personnesMin === undefined || o.personnesMin === null ? 1 : o.personnesMin;
  if (!entier(personnesMin) || personnesMin < 1 || personnesMin > PERSONNES_MIN_OFFRE_MAX) return refus(`Le minimum de personnes doit être compris entre 1 et ${PERSONNES_MIN_OFFRE_MAX}.`);

  const debutLe = lireJourReservation(o.debutLe);
  const finLe = lireJourReservation(o.finLe);
  if (debutLe === null || finLe === null) return refus("Dates invalides. Utilisez le format AAAA-MM-JJ.");
  const duree = ecartJours(debutLe, finLe);
  if (duree < 0 || duree > DUREE_OFFRE_MAX_JOURS) return refus(`La date de fin doit suivre la date de début, ${DUREE_OFFRE_MAX_JOURS} jours au plus.`);

  return { ok: true, valeurs: { type, pourcentage, portee, articleOffert, jours, heureDebutMin: d, heureFinMin: f, couvertsParJour: o.couvertsParJour, personnesMin, debutLe, finLe } };
}

/** Liste d'identifiants de réservation (`?ids=a,b,c`) : UUID, sans doublon, 200 au plus ; `null` si la liste est invalide. */
export function lireIdsReservations(v: unknown): string[] | null {
  if (typeof v !== "string" || v === "") return null;
  const ids = [...new Set(v.split(",").map((s) => s.trim().toLowerCase()))];
  if (ids.length > IDS_OFFRES_MAX || !ids.every((id) => REGEX_UUID.test(id))) return null;
  return ids;
}

// ---------- lecture STRICTE des réponses (pour le site) ----------

function illisible(): never {
  throw new Error("OFFRE_ILLISIBLE");
}
function objetExact(v: unknown, cles: readonly string[]): Record<string, unknown> {
  const o = objetPlat(v);
  if (!o || Object.keys(o).length !== cles.length || !cles.every((c) => Object.hasOwn(o, c))) return illisible();
  return o;
}
const libelleValide = (v: unknown): v is string => typeof v === "string" && v.trim().length >= 3 && v.length <= 120;

const CLES_OFFRE_RESTAURANT = ["id", "libelle", "arretee", ...CLES_OFFRE];

export function lireOffreRestaurant(v: unknown): OffreRestaurant {
  const o = objetExact(v, CLES_OFFRE_RESTAURANT);
  if (typeof o.id !== "string" || !REGEX_UUID.test(o.id) || !libelleValide(o.libelle) || typeof o.arretee !== "boolean") return illisible();
  const { id, libelle, arretee, ...corps } = o;
  const lu = lireCorpsCreationOffre(corps);
  if (!lu.ok) return illisible();
  return { id: id as string, libelle: libelle as string, arretee: arretee as boolean, ...lu.valeurs };
}

export function lireOffreDuJour(v: unknown): OffreDuJour {
  const o = objetExact(v, ["id", "type", "libelle", "heureDebutMin", "heureFinMin", "personnesMin", "placesRestantes"]);
  if (typeof o.id !== "string" || !REGEX_UUID.test(o.id) || !(TYPES_OFFRE_LOT1 as readonly unknown[]).includes(o.type) || !libelleValide(o.libelle)) return illisible();
  if (!entier(o.heureDebutMin) || !entier(o.heureFinMin) || !entier(o.personnesMin) || !entier(o.placesRestantes) || o.placesRestantes < 0) return illisible();
  return { id: o.id, type: o.type as TypeOffre, libelle: o.libelle, heureDebutMin: o.heureDebutMin, heureFinMin: o.heureFinMin, personnesMin: o.personnesMin, placesRestantes: o.placesRestantes };
}

/** Réponse de `GET /restaurant/offres` : les offres du restaurant et les bornes de la remise réglées par l'équipe. */
export function lireReponseOffresRestaurant(v: unknown): { offres: OffreRestaurant[]; remiseMin: number; remiseMax: number } {
  const o = objetExact(v, ["ok", "offres", "remiseMin", "remiseMax"]);
  if (o.ok !== true || !Array.isArray(o.offres) || !entier(o.remiseMin) || !entier(o.remiseMax)) return illisible();
  return { offres: o.offres.map(lireOffreRestaurant), remiseMin: o.remiseMin, remiseMax: o.remiseMax };
}

/** Réponse de `POST /restaurant/offres` et de `POST /restaurant/offres/:id/arreter`. */
export function lireReponseOffreRestaurant(v: unknown): OffreRestaurant {
  const o = objetExact(v, ["ok", "offre"]);
  if (o.ok !== true) return illisible();
  return lireOffreRestaurant(o.offre);
}

/** Réponse de `GET /reservations/restaurants/:id/offres?jour=`. */
export function lireReponseOffresDuJour(v: unknown): { restaurantId: string; jour: string; offres: OffreDuJour[] } {
  const o = objetExact(v, ["ok", "restaurantId", "jour", "offres"]);
  const jour = lireJourReservation(o.jour);
  if (o.ok !== true || typeof o.restaurantId !== "string" || !REGEX_UUID.test(o.restaurantId) || jour === null || !Array.isArray(o.offres)) return illisible();
  return { restaurantId: o.restaurantId, jour, offres: o.offres.map(lireOffreDuJour) };
}

/** Réponse de `GET /reservations/offres?ids=` et `GET /restaurant/offres/reservations?ids=` : seules les réservations qui ont une offre figurent. */
export function lireReponseOffresDeReservations(v: unknown): OffreDeReservation[] {
  const o = objetExact(v, ["ok", "offres"]);
  if (o.ok !== true || !Array.isArray(o.offres) || o.offres.length > IDS_OFFRES_MAX) return illisible();
  return o.offres.map((x) => {
    const e = objetExact(x, ["reservationId", "offre"]);
    if (typeof e.reservationId !== "string" || !REGEX_UUID.test(e.reservationId) || !libelleValide(e.offre)) return illisible();
    return { reservationId: e.reservationId, offre: e.offre };
  });
}
