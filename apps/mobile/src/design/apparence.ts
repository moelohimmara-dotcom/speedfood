/**
 * Apparence de l'application (Paramètres de l'application, 29/11/2026) : logique PURE, sans React ni React Native.
 *
 * Quatre modes dans un seul sélecteur : Clair, Sombre, Système (suit Android) et Personnalisé (base claire ou sombre + couleur d'accent).
 * Les couleurs sont centralisées PAR USAGE (fond, surface, texte, bordure, action principale, succès, avertissement, erreur) ; les anciens
 * noms des jetons (`couleurs` de tokens.ts) restent les mêmes clés, pour que la migration des écrans se fasse sans renommer chaque style.
 * Chaque palette est contrôlée par les tests (contrastes WCAG AA) : aucune combinaison proposée ne rend un texte illisible.
 */
export type ModeApparence = 'clair' | 'sombre' | 'systeme' | 'personnalise';
export type BaseApparence = 'clair' | 'sombre';
export type Accent = 'rouge' | 'mangue' | 'feuille' | 'lagune';

export interface PreferenceApparence { mode: ModeApparence; base: BaseApparence; accent: Accent }
export const PREFERENCE_PAR_DEFAUT: PreferenceApparence = { mode: 'clair', base: 'clair', accent: 'rouge' };

/** Clés d'usage. `surAction` : texte et icônes posés sur l'action principale (blanc sur rouge en clair, encre sombre sur accent clair en sombre). */
export interface Palette {
  id: string; sombre: boolean;
  fond: string; surface: string; surfaceAlt: string; encre: string; secondaire: string; bordure: string; contour: string; champBordure: string;
  action: string; surAction: string; actionTeinte: string; actionTeinteTexte: string;
  rouge: string; orange: string; mangue: string;
  succes: string; succesFond: string; avertissement: string; avertissementFond: string; danger: string; dangerFond: string;
  desactiveFond: string; desactiveTexte: string;
}

export const LIBELLES_MODES: Record<ModeApparence, string> = { clair: 'Clair', sombre: 'Sombre', systeme: 'Système', personnalise: 'Personnalisé' };
export const AIDES_MODES: Record<ModeApparence, string> = {
  clair: 'Fond crème, partout dans l’application.',
  sombre: 'Fond sombre, plus doux le soir.',
  systeme: 'Suit le réglage d’Android, et change avec lui.',
  personnalise: 'Votre base et votre couleur d’accent.',
};
export const LIBELLES_ACCENTS: Record<Accent, string> = { rouge: 'Rouge Speedfood', mangue: 'Mangue', feuille: 'Feuille', lagune: 'Lagune' };
export const ACCENTS: readonly Accent[] = ['rouge', 'mangue', 'feuille', 'lagune'];
/** Icône de chaque mode, comme le bouton Thème du site : soleil, lune, téléphone (suit Android), palette. */
export const ICONES_MODES = { clair: 'soleil', sombre: 'lune', systeme: 'telephoneAppareil', personnalise: 'palette' } as const satisfies Record<ModeApparence, string>;
export const MODES: readonly ModeApparence[] = ['clair', 'sombre', 'systeme', 'personnalise'];

// Charte Speedfood « Deep Flame » (variante D), les mêmes valeurs que le site (packages/shared/src/takeit/design.ts).
const CLAIR = {
  fond: '#F7F1DF', surface: '#FFFDF7', surfaceAlt: '#EFE5CC', encre: '#3D1F07', secondaire: '#6B4A2E', bordure: '#E6D9B8', contour: '#CDBB92', champBordure: '#8C6B4A',
  rouge: '#9B1315', orange: '#DB5716', mangue: '#E4A518',
  succes: '#136B4B', succesFond: '#E3F0E2', avertissement: '#7A4300', avertissementFond: '#FBEBC8', danger: '#9E3414', dangerFond: '#FBE5DA',
  desactiveFond: '#E6D9B8', desactiveTexte: '#5A3E26',
};
const SOMBRE = {
  fond: '#1A0D04', surface: '#2A1609', surfaceAlt: '#3B200D', encre: '#F3E9C4', secondaire: '#CDB58F', bordure: '#4A2C15', contour: '#6A4526', champBordure: '#9C7B58',
  rouge: '#F08A66', orange: '#DB5716', mangue: '#4D3B14',
  succes: '#4CC08F', succesFond: '#12301F', avertissement: '#F2C063', avertissementFond: '#3D2A0A', danger: '#F08A66', dangerFond: '#3D1A0E',
  desactiveFond: '#4A2C14', desactiveTexte: '#CDB58F',
};
/** Accent par base : action, texte posé dessus, fond teinté et texte sur ce fond teinté. */
const ACCENTS_PAR_BASE: Record<BaseApparence, Record<Accent, Pick<Palette, 'action' | 'surAction' | 'actionTeinte' | 'actionTeinteTexte'>>> = {
  clair: {
    rouge: { action: '#9B1315', surAction: '#FFF8E7', actionTeinte: '#F6E2C6', actionTeinteTexte: '#7A0F11' },
    mangue: { action: '#9A4A00', surAction: '#FFFEFC', actionTeinte: '#FCEBD7', actionTeinteTexte: '#7A3A00' },
    feuille: { action: '#2D6A30', surAction: '#FFFEFC', actionTeinte: '#E3F1E3', actionTeinteTexte: '#1F4D22' },
    lagune: { action: '#1F5F8B', surAction: '#FFFEFC', actionTeinte: '#E1EEF7', actionTeinteTexte: '#164A6E' },
  },
  sombre: {
    rouge: { action: '#E96C2A', surAction: '#1A0D04', actionTeinte: '#3B200D', actionTeinteTexte: '#F5C79A' },
    mangue: { action: '#FFB05C', surAction: '#17110E', actionTeinte: '#3A2812', actionTeinteTexte: '#FFC98F' },
    feuille: { action: '#8FD694', surAction: '#17110E', actionTeinte: '#1E3320', actionTeinteTexte: '#B5E6B8' },
    lagune: { action: '#8CC3F2', surAction: '#17110E', actionTeinte: '#16293A', actionTeinteTexte: '#B8DAF7' },
  },
};

export function palette(base: BaseApparence, accent: Accent): Palette {
  return { id: base + ':' + accent, sombre: base === 'sombre', ...(base === 'sombre' ? SOMBRE : CLAIR), ...ACCENTS_PAR_BASE[base][accent] };
}

/** Base et accent réellement appliqués. `systemeSombre` : ce qu'Android annonce (`null` = inconnu → clair). */
export function resoudre(p: PreferenceApparence, systemeSombre: boolean | null): { base: BaseApparence; accent: Accent } {
  if (p.mode === 'clair') return { base: 'clair', accent: 'rouge' };
  if (p.mode === 'sombre') return { base: 'sombre', accent: 'rouge' };
  if (p.mode === 'systeme') return { base: systemeSombre ? 'sombre' : 'clair', accent: 'rouge' };
  return { base: p.base, accent: p.accent };
}
export const paletteDe = (p: PreferenceApparence, systemeSombre: boolean | null): Palette => { const r = resoudre(p, systemeSombre); return palette(r.base, r.accent); };

/** Lecture tolérante du stockage : toute valeur illisible ou inconnue redonne la préférence par défaut (jamais d'écran cassé). */
export function lirePreference(texte: string | null | undefined): PreferenceApparence {
  if (!texte) return PREFERENCE_PAR_DEFAUT;
  try {
    const o = JSON.parse(texte) as Record<string, unknown>;
    const mode = MODES.includes(o.mode as ModeApparence) ? o.mode as ModeApparence : PREFERENCE_PAR_DEFAUT.mode;
    const base = o.base === 'sombre' ? 'sombre' : 'clair';
    const accent = ACCENTS.includes(o.accent as Accent) ? o.accent as Accent : 'rouge';
    return { mode, base, accent };
  } catch { return PREFERENCE_PAR_DEFAUT; }
}
export const ecrirePreference = (p: PreferenceApparence): string => JSON.stringify({ mode: p.mode, base: p.base, accent: p.accent });
export const CLE_APPARENCE = 'apparence_v1';

/** Contraste WCAG 2.x entre deux couleurs #RRGGBB. */
export function contraste(a: string, b: string): number {
  const lum = (h: string) => {
    const v = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
/** Couples texte/fond que l'interface utilise réellement : tous doivent atteindre 4,5:1 (texte courant), le contour des champs 3:1. */
export function couplesAControler(p: Palette): { nom: string; texte: string; fond: string; minimum: number }[] {
  return [
    { nom: 'encre/fond', texte: p.encre, fond: p.fond, minimum: 4.5 },
    { nom: 'encre/surface', texte: p.encre, fond: p.surface, minimum: 4.5 },
    { nom: 'secondaire/fond', texte: p.secondaire, fond: p.fond, minimum: 4.5 },
    { nom: 'secondaire/surface', texte: p.secondaire, fond: p.surface, minimum: 4.5 },
    { nom: 'surAction/action', texte: p.surAction, fond: p.action, minimum: 4.5 },
    { nom: 'action/surface', texte: p.action, fond: p.surface, minimum: 4.5 },
    { nom: 'action/fond', texte: p.action, fond: p.fond, minimum: 4.5 },
    { nom: 'actionTeinteTexte/actionTeinte', texte: p.actionTeinteTexte, fond: p.actionTeinte, minimum: 4.5 },
    { nom: 'succes/succesFond', texte: p.succes, fond: p.succesFond, minimum: 4.5 },
    { nom: 'avertissement/avertissementFond', texte: p.avertissement, fond: p.avertissementFond, minimum: 4.5 },
    { nom: 'danger/dangerFond', texte: p.danger, fond: p.dangerFond, minimum: 4.5 },
    { nom: 'danger/surface', texte: p.danger, fond: p.surface, minimum: 4.5 },
    { nom: 'desactiveTexte/desactiveFond', texte: p.desactiveTexte, fond: p.desactiveFond, minimum: 4.5 },
    { nom: 'encre/mangue', texte: p.encre, fond: p.mangue, minimum: 4.5 },
    { nom: 'champBordure/surface', texte: p.champBordure, fond: p.surface, minimum: 3 },
  ];
}
