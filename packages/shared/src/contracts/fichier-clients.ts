import type { LectureCorps } from "./reservation.ts";

/**
 * Fichier clients (SF-PIVOT-003, lot 5). Le restaurant et l'opérateur ne figurent jamais dans un corps : le serveur les tire du jeton.
 * Le fichier est calculé à partir des réservations du restaurant ; il n'existe aucune route qui prenne un restaurant en paramètre.
 */

export const NOTE_CLIENT_MAX = 300;

export interface PlatHabituel {
  nom: string;
  quantite: number;
}

export interface ClientFichier {
  telephone: string;
  nom: string;
  visites: number;
  absences: number;
  aVenir: number;
  derniereVenue: string | null;
  plats: PlatHabituel[];
  note: string | null;
}

export interface ReponseFichierClients {
  clients: ClientFichier[];
}

const REGEX_TELEPHONE = /^\+224[67][0-9]{8}$/;

const objet = (v: unknown) => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const entier = (v: unknown) => typeof v === "number" && Number.isInteger(v) && v >= 0;

/** Corps d'une note : texte vide = suppression de la note. */
export function lireCorpsNoteClient(v: unknown): LectureCorps<{ telephone: string; note: string }> {
  const o = objet(v);
  if (!o || Object.keys(o).some((c) => c !== "telephone" && c !== "note")) return { ok: false, message: "Note invalide." };
  if (typeof o.telephone !== "string" || !REGEX_TELEPHONE.test(o.telephone)) return { ok: false, message: "Numéro de client invalide." };
  if (typeof o.note !== "string") return { ok: false, message: "Note invalide." };
  const note = o.note.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim();
  if (note.length > NOTE_CLIENT_MAX) return { ok: false, message: `La note ne peut pas dépasser ${NOTE_CLIENT_MAX} caractères.` };
  return { ok: true, valeurs: { telephone: o.telephone, note } };
}

function lireClient(v: unknown): ClientFichier {
  const o = objet(v);
  const cles = ["telephone", "nom", "visites", "absences", "aVenir", "derniereVenue", "plats", "note"];
  if (!o || Object.keys(o).length !== cles.length || cles.some((c) => !Object.hasOwn(o, c))) throw new Error("FICHIER_ILLISIBLE");
  if (typeof o.telephone !== "string" || !REGEX_TELEPHONE.test(o.telephone) || typeof o.nom !== "string") throw new Error("FICHIER_ILLISIBLE");
  if (!entier(o.visites) || !entier(o.absences) || !entier(o.aVenir)) throw new Error("FICHIER_ILLISIBLE");
  if (o.derniereVenue !== null && (typeof o.derniereVenue !== "string" || Number.isNaN(Date.parse(o.derniereVenue)))) throw new Error("FICHIER_ILLISIBLE");
  if (o.note !== null && typeof o.note !== "string") throw new Error("FICHIER_ILLISIBLE");
  if (!Array.isArray(o.plats)) throw new Error("FICHIER_ILLISIBLE");
  const plats = o.plats.map((p): PlatHabituel => {
    const po = objet(p);
    if (!po || Object.keys(po).length !== 2 || typeof po.nom !== "string" || !entier(po.quantite)) throw new Error("FICHIER_ILLISIBLE");
    return { nom: po.nom, quantite: po.quantite as number };
  });
  return { telephone: o.telephone, nom: o.nom, visites: o.visites as number, absences: o.absences as number, aVenir: o.aVenir as number, derniereVenue: o.derniereVenue as string | null, plats, note: o.note as string | null };
}

/** Lecture STRICTE de la réponse : une forme douteuse est une panne. */
export function lireReponseFichierClients(v: unknown): ReponseFichierClients {
  const o = objet(v);
  if (!o || o.ok !== true || !Array.isArray(o.clients)) throw new Error("FICHIER_ILLISIBLE");
  return { clients: o.clients.map(lireClient) };
}
