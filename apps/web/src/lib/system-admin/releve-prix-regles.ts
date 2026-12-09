// Pur, sans dépendance : testable seul (npm run test:unit).
// Saisie des prix relevés par l'équipe : un champ `prix_<id du plat>` par plat, vide = rien relevé.

export const RELEVE_MAX_PLATS = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface LigneReleve { platId: string; prix: number }
export interface ErreurReleve { platId: string; message: string }

/** Prix entier en GNF, de 1 au plafond. Les espaces (dont l'insécable des milliers) sont acceptés : « 25 000 ». */
export function lireReleve(champs: Iterable<[string, unknown]>, prixMax: number): { lignes: LigneReleve[]; erreurs: ErreurReleve[]; tropDeLignes: boolean } {
  const lignes: LigneReleve[] = [];
  const erreurs: ErreurReleve[] = [];
  let vus = 0;
  for (const [nom, valeur] of champs) {
    if (!nom.startsWith("prix_") || typeof valeur !== "string") continue;
    const platId = nom.slice(5);
    const brut = valeur.replace(/[\s  ]/g, "");
    if (!brut) continue;
    if (!UUID.test(platId)) { erreurs.push({ platId, message: "plat inconnu." }); continue; }
    if (++vus > RELEVE_MAX_PLATS) return { lignes: [], erreurs: [], tropDeLignes: true };
    const prix = /^\d{1,12}$/.test(brut) ? Number(brut) : NaN;
    if (!Number.isSafeInteger(prix) || prix < 1 || prix > prixMax) erreurs.push({ platId, message: `le prix doit être un nombre entier en GNF, de 1 à ${prixMax.toLocaleString("fr-FR")}.` });
    else lignes.push({ platId, prix });
  }
  return { lignes, erreurs, tropDeLignes: false };
}
