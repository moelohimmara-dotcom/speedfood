// Charte Speedfood « Deep Flame » (variante D) : valeurs claires, les mêmes que apparence.ts, pour les écrans à couleurs fixes.
export const couleurs = {
  rouge: '#9B1315', action: '#9B1315', orange: '#DB5716', mangue: '#E4A518',
  fond: '#F7F1DF', surface: '#FFFDF7', encre: '#3D1F07', secondaire: '#6B4A2E',
  bordure: '#E6D9B8', surfaceAlt: '#EFE5CC', succes: '#136B4B', succesFond: '#E3F0E2',
  avertissementFond: '#FBEBC8', avertissement: '#7A4300',
  danger: '#9E3414', dangerFond: '#FBE5DA', desactiveFond: '#E6D9B8', desactiveTexte: '#5A3E26',
  // Boutons à cinq niveaux : le teinté et le contour sont des nuances de la même famille.
  actionTeinte: '#F6E2C6', actionTeinteTexte: '#7A0F11', contour: '#CDBB92',
  // Contour des champs de saisie et des cases : 3:1 au moins.
  champBordure: '#8C6B4A',
};
/**
 * Typographie du nouveau design, la même que le site : Unbounded pour les titres (large : titres courts), Figtree pour tout le reste.
 * Sur Android, ce sont des FAMILLES natives à graisses fixes (plugin expo-font, `app.json`) : `fontWeight` choisit le fichier.
 * Une graisse absente prend la plus proche (800 → 700). L'agrandissement système s'applique.
 */
export const polices = { titre: 'Unbounded', texte: 'Figtree' };

/** Échelles alignées sur le site (globals.css) — refonte 2026-11-09, phase 2. */
export const espacements = { x1: 4, x2: 8, x3: 12, x4: 16, x5: 20, x6: 24, x8: 32 };
export const rayons = { sm: 8, md: 14, lg: 20, xl: 24, pill: 999 };
export const durees = { rapide: 120, base: 200, interfaceMax: 300, editoriale: 600 };

/** Durée effective d'une animation : zéro en mouvement réduit, jamais au-dessus du plafond éditorial. */
export function dureeMouvement(reduit: boolean, duree: number): number {
  if (reduit) return 0;
  return Math.max(0, Math.min(duree, durees.editoriale));
}
