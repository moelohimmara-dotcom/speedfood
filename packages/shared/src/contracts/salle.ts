import { lireJourReservation, type LectureCorps } from "./reservation.ts";

/**
 * Plan de salle (SF-PIVOT-003, lot 4). Le restaurant et l'opérateur ne figurent jamais dans un corps : le serveur les tire du jeton.
 * Le numéro d'une table suit le format des QR de table (lettres, chiffres, espace, tiret, 10 caractères au plus).
 */

export const PLACES_TABLE_MIN = 1;
export const PLACES_TABLE_MAX = 50;
export const ZONE_TABLE_MAX = 40;
export const ZONE_PAR_DEFAUT = "Salle";
export const TABLES_PAR_RESERVATION_MAX = 6;

export interface TableSalle {
  id: string;
  numero: string;
  places: number;
  zone: string;
  active: boolean;
}

export interface AffectationJour {
  reservationId: string;
  tableIds: string[];
}

export interface ReponsePlanSalle {
  jour: string;
  tables: TableSalle[];
  affectations: AffectationJour[];
}

export interface ValeursTable {
  numero: string;
  places: number;
  zone: string;
}

export interface ValeursModificationTable {
  places?: number;
  zone?: string;
  active?: boolean;
}

const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REGEX_NUMERO = /^[A-Za-z0-9 -]{1,10}$/;
const CLES_TABLE = ["numero", "places", "zone"];
const CLES_MODIFICATION = ["places", "zone", "active"];

const objet = (v: unknown) => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const nettoyer = (v: string) => v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
const MESSAGE_PLACES = `Le nombre de places doit être compris entre ${PLACES_TABLE_MIN} et ${PLACES_TABLE_MAX}.`;
const MESSAGE_ZONE = `La zone doit faire de 1 à ${ZONE_TABLE_MAX} caractères.`;

function lirePlaces(v: unknown): number | null {
  return typeof v === "number" && Number.isInteger(v) && v >= PLACES_TABLE_MIN && v <= PLACES_TABLE_MAX ? v : null;
}

function lireZone(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const zone = nettoyer(v);
  return zone.length >= 1 && zone.length <= ZONE_TABLE_MAX ? zone : null;
}

export function lireCorpsTable(v: unknown): LectureCorps<ValeursTable> {
  const refus = (message: string) => ({ ok: false as const, message });
  const o = objet(v);
  if (!o || Object.keys(o).some((c) => !CLES_TABLE.includes(c))) return refus("Table invalide.");
  const numero = typeof o.numero === "string" ? nettoyer(o.numero) : "";
  if (!REGEX_NUMERO.test(numero)) return refus("Le numéro doit faire de 1 à 10 caractères : lettres, chiffres, espace ou tiret.");
  const places = lirePlaces(o.places);
  if (places === null) return refus(MESSAGE_PLACES);
  const zone = o.zone === undefined ? ZONE_PAR_DEFAUT : lireZone(o.zone);
  if (zone === null) return refus(MESSAGE_ZONE);
  return { ok: true, valeurs: { numero, places, zone } };
}

export function lireCorpsModificationTable(v: unknown): LectureCorps<ValeursModificationTable> {
  const refus = (message: string) => ({ ok: false as const, message });
  const o = objet(v);
  if (!o || Object.keys(o).some((c) => !CLES_MODIFICATION.includes(c)) || Object.keys(o).length === 0) return refus("Modification invalide.");
  const valeurs: ValeursModificationTable = {};
  if (Object.hasOwn(o, "places")) {
    const p = lirePlaces(o.places);
    if (p === null) return refus(MESSAGE_PLACES);
    valeurs.places = p;
  }
  if (Object.hasOwn(o, "zone")) {
    const z = lireZone(o.zone);
    if (z === null) return refus(MESSAGE_ZONE);
    valeurs.zone = z;
  }
  if (Object.hasOwn(o, "active")) {
    if (typeof o.active !== "boolean") return refus("Modification invalide.");
    valeurs.active = o.active;
  }
  return { ok: true, valeurs };
}

export function lireCorpsAffectation(v: unknown): LectureCorps<{ tableIds: string[] }> {
  const refus = { ok: false as const, message: `Choisissez de 0 à ${TABLES_PAR_RESERVATION_MAX} tables différentes.` };
  const o = objet(v);
  if (!o || Object.keys(o).some((c) => c !== "tableIds") || !Array.isArray(o.tableIds) || o.tableIds.length > TABLES_PAR_RESERVATION_MAX) return refus;
  const ids: string[] = [];
  for (const id of o.tableIds) {
    if (typeof id !== "string" || !REGEX_UUID.test(id) || ids.includes(id.toLowerCase())) return refus;
    ids.push(id.toLowerCase());
  }
  return { ok: true, valeurs: { tableIds: ids } };
}

function lireTable(v: unknown): TableSalle {
  const o = objet(v);
  if (!o || Object.keys(o).length !== 5 || typeof o.id !== "string" || !REGEX_UUID.test(o.id) || typeof o.numero !== "string" || !REGEX_NUMERO.test(o.numero)
    || lirePlaces(o.places) === null || lireZone(o.zone) === null || typeof o.active !== "boolean") throw new Error("PLAN_ILLISIBLE");
  return { id: o.id, numero: o.numero, places: o.places as number, zone: o.zone as string, active: o.active };
}

function lireAffectation(v: unknown): AffectationJour {
  const o = objet(v);
  if (!o || Object.keys(o).length !== 2 || typeof o.reservationId !== "string" || !REGEX_UUID.test(o.reservationId) || !Array.isArray(o.tableIds)
    || o.tableIds.some((t) => typeof t !== "string" || !REGEX_UUID.test(t))) throw new Error("PLAN_ILLISIBLE");
  return { reservationId: o.reservationId, tableIds: o.tableIds as string[] };
}

/** Lecture STRICTE de la réponse : une forme douteuse est une panne. */
export function lireReponsePlanSalle(v: unknown): ReponsePlanSalle {
  const o = objet(v);
  if (!o || o.ok !== true || lireJourReservation(o.jour) === null || !Array.isArray(o.tables) || !Array.isArray(o.affectations)) throw new Error("PLAN_ILLISIBLE");
  return { jour: o.jour as string, tables: o.tables.map(lireTable), affectations: o.affectations.map(lireAffectation) };
}
