/**
 * Précommande à la réservation (SF-PIVOT-003, lot 2) : contrat partagé entre l'API et le site. Les plats passent par de NOUVELLES routes : les réponses et la demande
 * existantes ne changent pas (l'application installée les lit strictement). Le navigateur n'envoie jamais de prix : plat, quantité et suppléments seulement.
 */
import { lireCorpsCreationReservation, type DemandeReservation } from "./reservation.ts";

export const LIGNES_PRECOMMANDE_MAX = 20;
export const QUANTITE_PLAT_MAX = 20;
export const OPTIONS_PAR_PLAT_MAX = 10;

export interface PlatDemande {
  menuItemId: string;
  quantite: number;
  optionIds: string[];
}
export type DemandeAvecPlats = DemandeReservation & { plats: PlatDemande[] };

export interface PlatPrecommande {
  nom: string;
  /** Une portion, suppléments compris, au prix du moment de la demande. */
  prixUnitaireGnf: number;
  quantite: number;
  options: string[];
}
export interface Precommande {
  reservationId: string;
  plats: PlatPrecommande[];
  /** Remise de l'offre quand elle porte sur toute la carte ; `null` sinon (elle reste appliquée sur place). */
  remisePct: number | null;
}

const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function objet(v: unknown): Record<string, unknown> | null {
  return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}
const entierEntre = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

export function lirePlatsDemandes(v: unknown): PlatDemande[] | null {
  if (!Array.isArray(v) || v.length < 1 || v.length > LIGNES_PRECOMMANDE_MAX) return null;
  const plats: PlatDemande[] = [];
  for (const brut of v) {
    const o = objet(brut);
    if (!o || Object.keys(o).some((c) => c !== "menuItemId" && c !== "quantite" && c !== "optionIds")) return null;
    if (typeof o.menuItemId !== "string" || !REGEX_UUID.test(o.menuItemId) || !entierEntre(o.quantite, 1, QUANTITE_PLAT_MAX)) return null;
    const options = o.optionIds ?? [];
    if (!Array.isArray(options) || options.length > OPTIONS_PAR_PLAT_MAX || !options.every((x) => typeof x === "string" && REGEX_UUID.test(x))) return null;
    const ids = (options as string[]).map((x) => x.toLowerCase());
    if (new Set(ids).size !== ids.length) return null;
    plats.push({ menuItemId: o.menuItemId.toLowerCase(), quantite: o.quantite, optionIds: ids });
  }
  return plats;
}

export function lireCorpsCreationAvecPlats(v: unknown): { ok: true; valeurs: DemandeAvecPlats } | { ok: false; message: string } {
  const o = objet(v);
  if (!o) return { ok: false, message: "Demande invalide." };
  const { plats: bruts, ...reste } = o;
  const plats = lirePlatsDemandes(bruts);
  if (!plats) return { ok: false, message: `Choisissez de 1 à ${LIGNES_PRECOMMANDE_MAX} plats, avec une quantité de 1 à ${QUANTITE_PLAT_MAX}.` };
  const demande = lireCorpsCreationReservation(reste);
  return demande.ok ? { ok: true, valeurs: { ...demande.valeurs, plats } } : demande;
}

export function totalPrecommande(p: { plats: readonly PlatPrecommande[]; remisePct: number | null }): { total: number; remise: number; aPayer: number } {
  const total = p.plats.reduce((somme, l) => somme + l.prixUnitaireGnf * l.quantite, 0);
  const remise = p.remisePct === null ? 0 : Math.round((total * p.remisePct) / 100);
  return { total, remise, aPayer: total - remise };
}

/** Lecture STRICTE de la réponse (site) : une forme douteuse lève, jamais un montant deviné. */
export function lireReponsePrecommandes(v: unknown): { precommandes: Precommande[] } {
  const illisible = (): never => {
    throw new Error("PRECOMMANDE_ILLISIBLE");
  };
  const o = objet(v);
  if (!o || o.ok !== true || !Array.isArray(o.precommandes)) return illisible();
  return {
    precommandes: o.precommandes.map((brut) => {
      const p = objet(brut);
      if (!p || typeof p.reservationId !== "string" || !REGEX_UUID.test(p.reservationId) || !Array.isArray(p.plats)) return illisible();
      if (p.remisePct !== null && !entierEntre(p.remisePct, 1, 100)) return illisible();
      return {
        reservationId: p.reservationId,
        remisePct: p.remisePct as number | null,
        plats: p.plats.map((l) => {
          const x = objet(l);
          if (!x || typeof x.nom !== "string" || !entierEntre(x.prixUnitaireGnf, 0, Number.MAX_SAFE_INTEGER) || !entierEntre(x.quantite, 1, QUANTITE_PLAT_MAX)) return illisible();
          if (!Array.isArray(x.options) || !x.options.every((n) => typeof n === "string")) return illisible();
          return { nom: x.nom, prixUnitaireGnf: x.prixUnitaireGnf, quantite: x.quantite, options: x.options as string[] };
        }),
      };
    }),
  };
}
