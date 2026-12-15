import { normaliserTelephone } from "../commande/telephone.ts";
import {
  MESSAGE_CRENEAU_HORS_PLAGE, NB_PERSONNES_MAX, NB_PERSONNES_MIN, NOM_RESERVATION_MAX, NOM_RESERVATION_MIN, NOTE_RESERVATION_MAX, PAS_CRENEAU_MINUTES,
  projeterReservationRestaurant, type LectureCorps, type ReservationRestaurant,
} from "./reservation.ts";

/**
 * Carnet du jour (SF-PIVOT-003, lot 3). Contrat SÉPARÉ de la liste des réservations : l'application installée lit celle-ci strictement, un champ de plus ou un téléphone
 * absent la rendrait illisible. Ni le restaurant ni l'opérateur ne figurent dans un corps : le serveur les tire du jeton.
 */

export const ORIGINES_RESERVATION = ["en_ligne", "telephone", "passage"] as const;
export type OrigineReservation = (typeof ORIGINES_RESERVATION)[number];
export const NOM_PASSAGE_PAR_DEFAUT = "Client de passage";

export type EntreeCarnet = Omit<ReservationRestaurant, "telephone"> & { telephone: string | null; origine: OrigineReservation };

export interface SaisieCarnet {
  origine: "telephone" | "passage";
  nom: string;
  telephone: string | null;
  nbPersonnes: number;
  creneau: string;
  note: string | null;
}

export interface ReponseCarnet {
  jour: string;
  entrees: EntreeCarnet[];
}

const CLES_SAISIE = ["origine", "nom", "telephone", "nbPersonnes", "creneau", "note"];
const CLES_ENTREE = ["id", "reference", "creneau", "nbPersonnes", "nom", "telephone", "note", "statut", "motif", "creeLe", "actionsPossibles", "origine"];
const REGEX_CRENEAU = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/;
/** Un numéro quelconque, le temps de vérifier les autres champs d'une entrée sans téléphone avec la lecture stricte existante. */
const TELEPHONE_DE_LECTURE = "+224600000000";

const texte = (v: unknown) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim() : "");
const objet = (v: unknown) => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

export function lireCorpsSaisieCarnet(v: unknown): LectureCorps<SaisieCarnet> {
  const refus = (message: string) => ({ ok: false as const, message });
  const o = objet(v);
  if (!o || Object.keys(o).some((cle) => !CLES_SAISIE.includes(cle))) return refus("Saisie invalide.");
  if (o.origine !== "telephone" && o.origine !== "passage") return refus("Indiquez s'il s'agit d'un appel ou d'un client de passage.");
  if (typeof o.creneau !== "string" || !REGEX_CRENEAU.test(o.creneau) || !Number.isFinite(Date.parse(o.creneau))) return refus("Heure invalide.");
  const instant = Date.parse(o.creneau);
  if (instant % (PAS_CRENEAU_MINUTES * 60_000) !== 0) return refus(MESSAGE_CRENEAU_HORS_PLAGE);
  if (typeof o.nbPersonnes !== "number" || !Number.isInteger(o.nbPersonnes) || o.nbPersonnes < NB_PERSONNES_MIN || o.nbPersonnes > NB_PERSONNES_MAX) {
    return refus(`Le nombre de personnes doit être compris entre ${NB_PERSONNES_MIN} et ${NB_PERSONNES_MAX}.`);
  }
  const nom = texte(o.nom) || (o.origine === "passage" ? NOM_PASSAGE_PAR_DEFAUT : "");
  if (nom.length < NOM_RESERVATION_MIN || nom.length > NOM_RESERVATION_MAX) return refus(`Indiquez un nom de ${NOM_RESERVATION_MIN} à ${NOM_RESERVATION_MAX} caractères.`);
  const saisi = texte(o.telephone);
  const telephone = saisi === "" ? null : normaliserTelephone(saisi);
  if (saisi !== "" && telephone === null) return refus("Numéro de téléphone invalide. Indiquez un numéro guinéen, par exemple 620 00 00 00.");
  if (o.origine === "telephone" && telephone === null) return refus("Le numéro est obligatoire pour une réservation par téléphone.");
  const note = texte(o.note) || null;
  if (note !== null && note.length > NOTE_RESERVATION_MAX) return refus(`La note ne peut pas dépasser ${NOTE_RESERVATION_MAX} caractères.`);
  return { ok: true, valeurs: { origine: o.origine, nom, telephone, nbPersonnes: o.nbPersonnes, creneau: new Date(instant).toISOString(), note } };
}

/** Une entrée, ou `null` si elle est douteuse (les clés en trop sont ignorées : c'est la projection du serveur). */
export function projeterEntreeCarnet(v: unknown): EntreeCarnet | null {
  const o = objet(v);
  if (!o || !(ORIGINES_RESERVATION as readonly unknown[]).includes(o.origine)) return null;
  const base = projeterReservationRestaurant({ ...o, telephone: o.telephone === null ? TELEPHONE_DE_LECTURE : o.telephone });
  return base ? { ...base, telephone: o.telephone === null ? null : base.telephone, origine: o.origine as OrigineReservation } : null;
}

/** Lecture STRICTE de la réponse : une forme douteuse est une panne. */
export function lireReponseCarnet(v: unknown): ReponseCarnet {
  const o = objet(v);
  if (!o || o.ok !== true || typeof o.jour !== "string" || !Array.isArray(o.entrees)) throw new Error("CARNET_ILLISIBLE");
  const entrees = o.entrees.map((e) => {
    const brut = objet(e);
    const lue = brut && Object.keys(brut).every((cle) => CLES_ENTREE.includes(cle)) ? projeterEntreeCarnet(brut) : null;
    if (!lue) throw new Error("CARNET_ILLISIBLE");
    return lue;
  });
  return { jour: o.jour, entrees };
}
