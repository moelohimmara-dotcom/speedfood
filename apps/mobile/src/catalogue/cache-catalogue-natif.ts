import { type SQLiteBindParams } from 'expo-sqlite';
import { ouvrirBaseEnSerie } from '../stockage/ouverture-serie';
import { ENTREES_MAX, VALIDITE_CACHE_MS, valeurDepuisLignesBrutes, type StockageCache } from './cache-catalogue';

/**
 * Stockage du cache hors ligne du catalogue (B13) : une petite base SQLite dédiée (`speedfood-catalogue-cache.db`),
 * clé/valeur avec l'horodatage porté par la valeur elle-même. Que des données publiques du catalogue ; rien de personnel.
 * Même patron d'ouverture que le panier réel : une seule ouverture partagée, refermée en cas d'échec d'initialisation.
 */
let ouverture: Promise<StockageCache> | null = null;

async function ouvrir(): Promise<StockageCache> {
  const base = await ouvrirBaseEnSerie('speedfood-catalogue-cache.db');
  try {
    const init = await base.prepareAsync('CREATE TABLE IF NOT EXISTS cache_catalogue (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL)');
    try { await init.executeAsync(); } finally { await init.finalizeAsync(); }
    // Horodatage d'écriture pour la purge (colonne ajoutée le 29/11/2026 ; déjà présente : l'erreur est ignorée).
    try { const ajout = await base.prepareAsync('ALTER TABLE cache_catalogue ADD COLUMN ecrit_le INTEGER NOT NULL DEFAULT 0'); try { await ajout.executeAsync(); } finally { await ajout.finalizeAsync(); } } catch { /* colonne déjà là */ }
    async function executer(sql: string, params: unknown[], lecture: boolean): Promise<unknown[]> {
      const statement = await base.prepareAsync(sql);
      try {
        if (lecture) {
          const resultat = await statement.executeForRawResultAsync(params as SQLiteBindParams);
          return (await resultat.getAllAsync()) as unknown[];
        }
        await statement.executeAsync(params as SQLiteBindParams);
        return [];
      } finally { await statement.finalizeAsync(); }
    }
    return {
      async lire(cle: string) {
        const lignes = await executer('SELECT valeur FROM cache_catalogue WHERE cle = ?', [cle], true);
        return valeurDepuisLignesBrutes(lignes);
      },
      async ecrire(cle: string, valeur: string) {
        await executer('INSERT OR REPLACE INTO cache_catalogue (cle, valeur, ecrit_le) VALUES (?, ?, ?)', [cle, valeur, Date.now()], false);
      },
      async purger(avantLe: number, garder: number) {
        await executer('DELETE FROM cache_catalogue WHERE ecrit_le < ?', [avantLe], false);
        await executer('DELETE FROM cache_catalogue WHERE cle NOT IN (SELECT cle FROM cache_catalogue ORDER BY ecrit_le DESC LIMIT ?)', [garder], false);
      },
    };
  } catch (e) {
    await base.closeAsync().catch(() => undefined);
    throw e;
  }
}

export function ouvrirStockageCacheCatalogue(): Promise<StockageCache> {
  // Purge une fois par ouverture (par session de l'appli) : jamais bloquante, une panne laisse le cache tel quel.
  ouverture ??= ouvrir().then(s => { void s.purger?.(Date.now() - VALIDITE_CACHE_MS, ENTREES_MAX).catch(() => undefined); return s; }).catch(e => { ouverture = null; throw e; });
  return ouverture;
}
