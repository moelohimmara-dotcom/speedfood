import { lireCorpsSaisieCarnet, type EntreeCarnet, type SaisieCarnet } from "../contracts/carnet";
import type { Precommande } from "../contracts/precommande";
import { creneauIso, formaterHeure } from "./creneaux";

/** Aides d'affichage du carnet du jour (SF-PIVOT-003, lot 3). */

export interface PlatAPreparer {
  libelle: string;
  quantite: number;
}

export interface HeureCarnet {
  heure: string;
  couverts: number;
  plats: PlatAPreparer[];
  entrees: EntreeCarnet[];
}

/** Ce qui occupe la salle ou la cuisine : ni refusé, ni annulé, ni absent. */
const ATTENDUS = new Set(["demandee", "confirmee", "honoree"]);

function additionner(total: Map<string, number>, precommande: Precommande | undefined): void {
  for (const p of precommande?.plats ?? []) {
    const libelle = p.options.length === 0 ? p.nom : `${p.nom} (${p.options.join(", ")})`;
    total.set(libelle, (total.get(libelle) ?? 0) + p.quantite);
  }
}

const trier = (total: Map<string, number>): PlatAPreparer[] =>
  [...total].map(([libelle, quantite]) => ({ libelle, quantite })).sort((a, b) => b.quantite - a.quantite || a.libelle.localeCompare(b.libelle, "fr"));

export function resumerCarnet(entrees: readonly EntreeCarnet[], precommandes: ReadonlyMap<string, Precommande>): { couverts: number; plats: PlatAPreparer[]; heures: HeureCarnet[] } {
  const heures = new Map<string, { couverts: number; plats: Map<string, number>; entrees: EntreeCarnet[] }>();
  const jour = new Map<string, number>();
  let couverts = 0;
  for (const e of [...entrees].sort((a, b) => Date.parse(a.creneau) - Date.parse(b.creneau))) {
    const cle = `${formaterHeure(e.creneau).slice(0, 2)}:00`;
    let h = heures.get(cle);
    if (!h) heures.set(cle, (h = { couverts: 0, plats: new Map(), entrees: [] }));
    h.entrees.push(e);
    if (!ATTENDUS.has(e.statut)) continue;
    h.couverts += e.nbPersonnes;
    couverts += e.nbPersonnes;
    additionner(h.plats, precommandes.get(e.id));
    additionner(jour, precommandes.get(e.id));
  }
  return { couverts, plats: trier(jour), heures: [...heures].map(([heure, h]) => ({ heure, couverts: h.couverts, plats: trier(h.plats), entrees: h.entrees })) };
}

/** Les champs du formulaire deviennent le corps envoyé à l'API, vérifié par le même contrat qu'elle. */
export function construireSaisie(c: Record<"origine" | "nom" | "telephone" | "nbPersonnes" | "jour" | "heure" | "note", string>): { ok: true; corps: SaisieCarnet } | { ok: false; message: string } {
  const creneau = creneauIso(c.jour, c.heure);
  if (creneau === null) return { ok: false, message: "Choisissez l'heure." };
  const lu = lireCorpsSaisieCarnet({ origine: c.origine, nom: c.nom, telephone: c.telephone, nbPersonnes: Number(c.nbPersonnes), creneau, note: c.note });
  return lu.ok ? { ok: true, corps: lu.valeurs } : { ok: false, message: lu.message };
}

/** « HH:MM » du quart d'heure en cours (heure de Conakry = UTC). */
export function quartDHeure(maintenant: Date): string {
  return formaterHeure(new Date(Math.floor(maintenant.getTime() / 900_000) * 900_000).toISOString());
}
