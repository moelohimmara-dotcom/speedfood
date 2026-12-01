import { ORIGINE_CATALOGUE } from './client.ts';
import { MAX_LIGNES_MESURE, lireStatsServies, type LigneMesure, type RubriqueMesuree, type StatBras } from '../../../../packages/shared/src/menu/apprentissage.ts';

/**
 * Mesure ANONYME de l'appli (lot 3 de la recherche, porté le 01/12/2026) : mêmes compteurs que le site (rubrique, bras, affiché ou touché),
 * envoyés à l'API par petits lots. Aucun jeton, aucun identifiant d'appareil, aucun cookie : seulement « la famille riz sauce a été montrée ».
 * Coupée quand le client a désactivé les suggestions personnalisées (Mes préférences) : c'est le seul « ne pas me suivre » de l'appli.
 * Une panne réseau perd le lot, sans jamais gêner l'écran ni réessayer en boucle.
 */

type Envoyeur = (lignes: LigneMesure[]) => Promise<void>;

export interface FileMesures {
  noter(lignes: readonly LigneMesure[]): void;
  /** Envoie tout de suite ce qui attend (sortie d'écran, passage en arrière-plan). */
  vider(): void;
  autoriser(oui: boolean): void;
  enAttente(): number;
}

/** File de mesures : envoi groupé après `delaiMs`, ou dès 40 lignes. Pure (horloge et envoi injectés) pour les tests. */
export function creerFileMesures(envoyer: Envoyeur, delaiMs = 4000, minuter: (f: () => void, ms: number) => unknown = setTimeout): FileMesures {
  let file: LigneMesure[] = [];
  let autorise = true;
  let minuterie = false;
  const vider = () => {
    minuterie = false;
    while (file.length > 0) {
      const lot = file.slice(0, MAX_LIGNES_MESURE);
      file = file.slice(MAX_LIGNES_MESURE);
      void envoyer(lot).catch(() => undefined);
    }
  };
  return {
    noter(lignes) {
      if (!autorise || lignes.length === 0) return;
      file.push(...lignes);
      // Plafond de sécurité : une rafale anormale n'occupe jamais la mémoire.
      if (file.length > 4 * MAX_LIGNES_MESURE) file = file.slice(-4 * MAX_LIGNES_MESURE);
      if (file.length >= MAX_LIGNES_MESURE) return vider();
      if (!minuterie) { minuterie = true; minuter(vider, delaiMs); }
    },
    vider,
    autoriser(oui) { autorise = oui; if (!oui) file = []; },
    enAttente: () => file.length,
  };
}

/** Envoi d'un lot à l'API : POST sans identité ; toute réponse est ignorée. */
export async function envoyerMesures(lignes: LigneMesure[], fetcher: typeof fetch = fetch): Promise<void> {
  const controle = new AbortController(); const minuterie = setTimeout(() => controle.abort(), 8000);
  try {
    await fetcher(ORIGINE_CATALOGUE + '/api/v1/mesures', { method: 'POST', credentials: 'omit', signal: controle.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(lignes) });
  } catch { /* lot perdu : ce sont des statistiques */ } finally { clearTimeout(minuterie); }
}

/** La file de l'appli (une seule). */
export const fileMesures = creerFileMesures(lignes => envoyerMesures(lignes));

/** Lignes « affiché » pour une rubrique : une par carte montrée (comme le site : trois plats voisins = trois affichages du bras « voisin »). */
export function lignesAffiche(rubrique: RubriqueMesuree, bras: readonly string[]): LigneMesure[] {
  return bras.filter(b => /^[a-z0-9_-]{1,40}$/.test(b)).slice(0, MAX_LIGNES_MESURE).map(b => ({ rubrique, bras: b, evenement: 'affiche' as const }));
}

export function noterToucher(rubrique: RubriqueMesuree, bras: string | undefined, file: FileMesures = fileMesures): void {
  if (bras && /^[a-z0-9_-]{1,40}$/.test(bras)) file.noter([{ rubrique, bras, evenement: 'touche' }]);
}

const DUREE_STATS_MS = 10 * 60 * 1000;
let stats: { lues: number; valeur: Map<string, Map<string, StatBras>> } | null = null;
let enCours: Promise<Map<string, Map<string, StatBras>>> | null = null;

/** Compteurs des rubriques explorées (ordre de Thompson), gardés 10 minutes. Panne = statistiques vides (ordre d'origine). */
export async function lireStatsExploration(fetcher: typeof fetch = fetch, maintenant = Date.now()): Promise<Map<string, Map<string, StatBras>>> {
  if (stats && maintenant - stats.lues < DUREE_STATS_MS) return stats.valeur;
  enCours ??= (async () => {
    const controle = new AbortController(); const minuterie = setTimeout(() => controle.abort(), 8000);
    try {
      const r = await fetcher(ORIGINE_CATALOGUE + '/api/v1/mesures/stats', { method: 'GET', credentials: 'omit', signal: controle.signal, headers: { Accept: 'application/json' } });
      if (!r.ok || !(r.headers.get('content-type') ?? '').includes('application/json')) return new Map();
      const texte = await r.text(); if (texte.length > 65536) return new Map();
      const valeur = lireStatsServies(JSON.parse(texte));
      stats = { lues: maintenant, valeur };
      return valeur;
    } catch { return new Map(); } finally { clearTimeout(minuterie); enCours = null; }
  })();
  return enCours;
}

/** Pour les tests : oublie les statistiques gardées. */
export function oublierStatsExploration(): void { stats = null; enCours = null; }
